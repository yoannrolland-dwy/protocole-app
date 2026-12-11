package com.yoannrolland.protocole

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Page sans écran de Jeffrey (chantier J, architecture validée par J0, voir ROADMAP.md) : la page
 * `brief.html` de l'app, chargée dans une WebView jamais affichée, à la même origine que l'app
 * (https://localhost, donc même stockage). Elle répond à Monsieur depuis la notification (J4.3) et
 * rend la main par `finish` avec la notification à afficher. Toute la logique reste en JavaScript.
 *
 * Depuis le 01/11/2026 (v3.148.0), le brief du matin ne passe plus par ici : il part dans l'app,
 * quand Monsieur note son genou (le genou ne se note que dans l'app). Plus aucun réveil du brief.
 */
object BriefRunner {
    private const val TAG = "JeffreyBrief"
    const val CHANNEL = "jeffrey"
    const val NOTIF_ID = 5050
    // Service au premier plan (BriefService) : identifiant à part, pour que son arrêt n'efface
    // jamais la notification de la conversation (J4.3).
    const val SERVICE_NOTIF_ID = 5052
    private const val THREAD_PREFS = "jeffrey_thread"
    // Un réveil en arrière-plan dispose d'environ une minute (goAsync) : on rend la main avant.
    private const val TIMEOUT_MS = 55_000L
    const val REPLY_FAILED = "Je n'ai pas pu vous répondre à temps, Monsieur. Réessayez dans un instant."
    private val pool = Executors.newCachedThreadPool()

    /** Réponse de Monsieur depuis la notification (J4.3) : la page répond (`?mode=reply`) avec
     *  `payload` ({ kind: text | quick | confirm, … }), puis rend le fil à afficher. */
    /** `lease` : ticket du service pris par le bouton de la notification ; la page le rend à la fin. */
    fun runReply(context: Context, payload: String, lease: Long? = null, done: () -> Unit) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Main).launch { startPage(app, payload, "mode=reply", done, lease, reply = true) }
    }

    /** Sauvegarde sur le serveur (02/11/2026, réveils de 14 h et 23 h) : la page exporte les
     *  données et les envoie (`?mode=backup`), sans notification à afficher. */
    fun runBackup(context: Context, slot: String, done: () -> Unit) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Main).launch { startPage(app, "{}", "mode=backup&slot=${java.net.URLEncoder.encode(slot, "UTF-8")}", done) }
    }

    /** G2 (05/11/2026) : une minute après le signal envoyé à JEFFREY, app quittée. La page relit
     *  l'état (`?mode=signal`) : JEFFREY a confirmé → copie du matin ; sinon brief de PROTOCOLE. */
    fun runSignalCheck(context: Context, done: () -> Unit) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Main).launch { startPage(app, "{}", "mode=signal", done) }
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    private fun startPage(context: Context, payload: String, query: String, done: () -> Unit, lease: Long? = null, reply: Boolean = false) {
        val handler = Handler(Looper.getMainLooper())
        val finished = AtomicBoolean(false)
        val web = WebView(context)
        // Ticket du service pour CETTE page (et sa voix) : jamais l'arrêt d'une autre (point 16).
        val held = java.util.concurrent.atomic.AtomicReference<Long?>(lease)
        val finish: (String) -> Unit = { json ->
            if (finished.compareAndSet(false, true)) {
                handler.post {
                    val stop = { BriefServiceLease.release(context, held.getAndSet(null)) }
                    // Jamais le contenu dans le journal : un message d'erreur JSON reprend le texte lu,
                    // clé de la voix comprise (audit, point 21).
                    runCatching { handleResult(context, json) }.onFailure { Log.e(TAG, "résultat : ${it.javaClass.simpleName}") }
                    // Réponse depuis la notification sans résultat (délai de 55 s, page en erreur) : la
                    // notification restait sur « … », sans bouton. Elle revient avec ses boutons (point 16).
                    if (reply && runCatching { JSONObject(json).optJSONObject("notify") == null }.getOrDefault(true)) {
                        runCatching { postReplyFailed(context) }
                    }
                    web.destroy()
                    // G3 : réponse depuis la notification, brief de secours… l'app ouverte relit ses données.
                    ExternalWrites.notifyApp()
                    // Voix (29/10/2026) : le brief est préparé en audio juste après sa notification
                    // (serveur Oracle), gardé sur le téléphone pour être écouté sans attendre ni
                    // réseau. Lu tout de suite si un casque est branché (31/10/2026 : casque = Jeffrey parle).
                    // Le service au premier plan garde l'app (et le réseau) le temps de la synthèse.
                    val voice = runCatching { voiceOf(json) }.getOrNull()
                    // Voix coupée (01/11/2026) : la page n'en envoie pas, et begin() refuse de toute
                    // façon ; le service s'arrête aussitôt, la notification écrite est déjà partie.
                    val started = voice?.let {
                        val arr = voice.getJSONArray("chunks")
                        val chunks = (0 until arr.length()).map { arr.getString(it) }
                        val play = voice.optBoolean("play") && Headset.connected(context) != null
                        JeffreySpeech.begin(
                            context, "brief-${System.currentTimeMillis()}",
                            JeffreySpeech.Config(voice.getString("url").trimEnd('/'), voice.getString("key"), voice.optDouble("speed", 1.2).toFloat()),
                            play, voice.optString("cacheKey").ifEmpty { null }, chunks, true,
                        ) { handler.post { stop() } }
                    } == true
                    if (started) handler.postDelayed({ stop() }, 150_000) else stop()
                    done()
                }
            }
        }
        handler.postDelayed({ finish("{\"error\":\"délai dépassé\"}") }, TIMEOUT_MS)

        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.addJavascriptInterface(Bridge(context, payload, web, handler, finish, held), "BriefBridge")
        web.webViewClient = object : WebViewClient() {
            // Fichiers de l'app servis depuis assets/public (comme Capacitor), à la même origine.
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url
                if (url.host != "localhost") return null
                val path = url.path?.trimStart('/')?.ifEmpty { "index.html" } ?: "index.html"
                return try {
                    WebResourceResponse(mime(path), "utf-8", context.assets.open("public/$path"))
                } catch (e: Exception) {
                    WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                }
            }
        }
        web.loadUrl("https://localhost/brief.html?$query")
    }

    private fun mime(path: String) = when (path.substringAfterLast('.', "")) {
        "html" -> "text/html"
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "woff2" -> "font/woff2"
        else -> "application/octet-stream"
    }

    /** Voix du brief préparée par la page : { url, key, speed, chunks, cacheKey, play } ou null. */
    private fun voiceOf(json: String): JSONObject? {
        val v = JSONObject(json).optJSONObject("notify")?.optJSONObject("voice") ?: return null
        if (v.optString("url").isBlank() || v.optString("key").isBlank() || (v.optJSONArray("chunks")?.length() ?: 0) == 0) return null
        return v
    }

    /** Ce que la page rend : { notify: { kind, text, alert, spec?, voice? } | null } ou { error }.
     *  `spec` : notification de conversation (J4.3, voir postThread). */
    private fun handleResult(context: Context, json: String) {
        val r = JSONObject(json)
        if (r.has("error")) Log.w(TAG, "page : ${r.optString("error")}")
        val n = r.optJSONObject("notify")
        val spec = n?.optJSONObject("spec")
        if (spec != null) postThread(context, spec.toString(), n.optBoolean("alert"))
        else if (n != null) post(context, n.optString("text"), n.optBoolean("alert"))
    }

    fun ensureChannel(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Jeffrey", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Brief du matin et messages de Jeffrey"
            })
        }
    }

    /** Une seule notification Jeffrey, mise à jour sur place. `alert` : sonne (relance de 9 h,
     *  brief) ; sinon mise à jour silencieuse. Un tap ouvre la conversation dans l'app. */
    fun post(context: Context, text: String, alert: Boolean, ongoing: Boolean = false) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
        ensureChannel(context)
        val open = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("open_tab", "jeffrey")
        val pi = PendingIntent.getActivity(context, NOTIF_ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Jeffrey")
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(pi)
            .setAutoCancel(!ongoing)
            .setOngoing(ongoing)
            .setSilent(!alert)
            .build()
        try { NotificationManagerCompat.from(context).notify(NOTIF_ID, n) } catch (e: SecurityException) { Log.w(TAG, "notification", e) }
    }

    fun storedSpec(context: Context): JSONObject? =
        context.getSharedPreferences(THREAD_PREFS, Context.MODE_PRIVATE).getString("spec", null)
            ?.let { runCatching { JSONObject(it) }.getOrNull() }

    private fun openIntent(context: Context): PendingIntent {
        val open = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("open_tab", "jeffrey")
        return PendingIntent.getActivity(context, NOTIF_ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun actionIntent(context: Context, action: String, req: Int, mutable: Boolean = false, fill: Intent.() -> Unit = {}): PendingIntent {
        val i = Intent(context, JeffreyNotifReceiver::class.java).setAction(action).apply(fill)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (mutable) PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_IMMUTABLE)
        return PendingIntent.getBroadcast(context, req, i, flags)
    }

    /**
     * Notification de conversation de Jeffrey (J4.3, choix de Yoann) : le fil du jour façon
     * messagerie, et trois boutons au plus (limite d'Android) — Écouter (dernier message, depuis le
     * cache), Répondre (champ de réponse), puis la réponse rapide proposée par Jeffrey ou
     * « Confirmer » quand une action attend. Douleur au genou sans réponse sur la base : Répondre,
     * « Revenu à la base », « Pas revenu ». `spec` vient de notificationSpec (jeffreyNotify.js) ;
     * il est gardé pour Écouter et pour afficher la réponse de Monsieur pendant que Jeffrey écrit.
     */
    fun postThread(context: Context, specJson: String, alert: Boolean, pending: Boolean = false) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
        if (!pending) context.getSharedPreferences(THREAD_PREFS, Context.MODE_PRIVATE).edit().putString("spec", specJson).apply()
        ensureChannel(context)
        val spec = JSONObject(specJson)
        val me = Person.Builder().setName("Monsieur").setKey("monsieur").build()
        val jeffrey = Person.Builder().setName("Jeffrey").setKey("jeffrey").build()
        val style = NotificationCompat.MessagingStyle(me)
        val msgs = spec.optJSONArray("messages")
        val now = System.currentTimeMillis()
        val count = msgs?.length() ?: 0
        for (i in 0 until count) {
            val m = msgs!!.getJSONObject(i)
            style.addMessage(m.optString("text"), now - (count - i) * 1_000L, if (m.optBoolean("me")) me else jeffrey)
        }
        if (count == 0 && spec.optString("text").isNotBlank()) style.addMessage(spec.optString("text"), now, jeffrey)
        val confirm = spec.optJSONObject("confirm")
        if (pending) style.addMessage("…", now, jeffrey)
        else if (confirm != null) style.addMessage("À confirmer : ${confirm.optString("label")}", now, jeffrey)
        val b = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setStyle(style)
            .setContentIntent(openIntent(context))
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setSilent(!alert)
        if (!pending) {
            val icon = R.drawable.ic_jeffrey_bell
            val reply = NotificationCompat.Action.Builder(icon, "Répondre",
                actionIntent(context, JeffreyNotifReceiver.ACTION_REPLY, 5060, mutable = true))
                .addRemoteInput(RemoteInput.Builder(JeffreyNotifReceiver.KEY_REPLY).setLabel("Répondre à Jeffrey").build())
                .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY)
                .setAllowGeneratedReplies(false)
                .build()
            fun confirmAction(label: String, req: Int, baseline: Boolean?) = NotificationCompat.Action.Builder(icon, label,
                actionIntent(context, JeffreyNotifReceiver.ACTION_CONFIRM, req) {
                    putExtra("entryId", confirm!!.optString("entryId")); putExtra("actionId", confirm.optString("actionId"))
                    if (baseline != null) putExtra("baseline", baseline)
                }).build()
            if (confirm?.optBoolean("needsBaseline") == true) {
                b.addAction(reply)
                b.addAction(confirmAction("Revenu à la base", 5062, true))
                b.addAction(confirmAction("Pas revenu", 5063, false))
            } else {
                if (spec.optJSONObject("listen") != null) {
                    b.addAction(NotificationCompat.Action.Builder(icon, "Écouter", actionIntent(context, JeffreyNotifReceiver.ACTION_LISTEN, 5061)).build())
                }
                b.addAction(reply)
                val quick = spec.optJSONObject("quick")
                if (confirm != null) b.addAction(confirmAction("Confirmer", 5062, null))
                else if (quick != null) b.addAction(NotificationCompat.Action.Builder(icon, quick.optString("label"),
                    actionIntent(context, JeffreyNotifReceiver.ACTION_QUICK, 5064) {
                        putExtra("text", quick.optString("label")); putExtra("quickFor", quick.optString("quickFor"))
                    }).build())
            }
        }
        try { NotificationManagerCompat.from(context).notify(NOTIF_ID, b.build()) } catch (e: SecurityException) { Log.w(TAG, "notification", e) }
    }

    /** Réponse depuis la notification sans résultat : le dernier fil affiché revient, boutons
     *  compris, avec une phrase claire. Rien n'est écrit dans la conversation. */
    private fun postReplyFailed(context: Context) {
        val spec = storedSpec(context) ?: JSONObject()
        val msgs = spec.optJSONArray("messages") ?: org.json.JSONArray()
        msgs.put(JSONObject().put("me", false).put("text", REPLY_FAILED))
        spec.put("messages", msgs)
        postThread(context, spec.toString(), alert = false)
    }

    /** Pendant que Jeffrey répond : la réponse de Monsieur s'ajoute au fil, sans boutons (Android
     *  attend aussi cette mise à jour pour arrêter l'indicateur du champ de réponse). */
    fun postPending(context: Context, userText: String?) {
        val spec = storedSpec(context) ?: JSONObject()
        if (!userText.isNullOrBlank()) {
            val msgs = spec.optJSONArray("messages") ?: org.json.JSONArray()
            msgs.put(JSONObject().put("me", true).put("text", userText))
            spec.put("messages", msgs)
        }
        postThread(context, spec.toString(), alert = false, pending = true)
    }

    /** Pont exposé à la page sous `window.BriefBridge`. */
    private class Bridge(
        private val context: Context, private val payload: String, private val web: WebView,
        private val handler: Handler, private val onFinish: (String) -> Unit,
        private val held: java.util.concurrent.atomic.AtomicReference<Long?>,
    ) {
        /** Réponse de Monsieur depuis la notification (J4.3), "{}" pour une sauvegarde. */
        @JavascriptInterface fun payload(): String = payload

        // Service au premier plan le temps de l'appel (BriefService : rend le réseau quand
        // l'économie d'énergie le coupe aux apps en arrière-plan). Repli : simple notification.
        // Un ticket par page (point 16) : un second appel ne fait que changer le texte.
        @JavascriptInterface fun preparing(text: String) {
            val ok = if (held.get() != null) BriefServiceLease.update(context, text)
                else BriefServiceLease.acquire(context, text)?.also { held.set(it) } != null
            if (!ok) post(context, text, alert = false, ongoing = true)
        }

        @JavascriptInterface fun finish(json: String) = onFinish(json)

        /** 11/12/2026 : genou au rouge après une douleur confirmée depuis la notification → signal de santé. */
        @JavascriptInterface fun signalSante(json: String) {
            JeffreySignal.sendSante(context, json)
        }

        /** POST relayé (LiteLLM ne répond pas au CORS) ; la réponse revient entière à la page. */
        @JavascriptInterface fun http(id: String, url: String, headersJson: String, body: String) {
            pool.execute {
                var status = -1
                var text = ""
                try {
                    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"; doOutput = true; connectTimeout = 15_000; readTimeout = 50_000
                        val h = JSONObject(headersJson)
                        h.keys().forEach { setRequestProperty(it, h.getString(it)) }
                    }
                    conn.outputStream.use { it.write(body.toByteArray()) }
                    status = conn.responseCode
                    text = (if (status in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
                    conn.disconnect()
                } catch (e: Exception) {
                    // Seulement le type : un en-tête refusé peut citer sa valeur (clé) dans le message.
                    Log.w(TAG, "http : ${e.javaClass.simpleName}")
                    text = if (e is java.io.IOException) (e.message ?: "erreur réseau") else "erreur de requête"
                }
                handler.post {
                    web.evaluateJavascript("window.__briefHttpDone(${JSONObject.quote(id)}, $status, ${JSONObject.quote(text)})", null)
                }
            }
        }

        /** Requête vers le serveur de sauvegarde (02/11/2026) : PUT ou GET, réponse entière. */
        @JavascriptInterface fun request(id: String, method: String, url: String, headersJson: String, body: String?) {
            BackupHttp.async(method, url, JSONObject(headersJson), body) { status, text ->
                handler.post {
                    web.evaluateJavascript("window.__briefHttpDone(${JSONObject.quote(id)}, $status, ${JSONObject.quote(text)})", null)
                }
            }
        }
    }
}

/**
 * Réglage « brief du matin » (Activé / Désactivé) et nettoyage des anciens réveils. Depuis le
 * 01/11/2026 (v3.148.0), le brief part dans l'app quand Monsieur note son genou : plus aucun
 * réveil n'est programmé. `cancel` retire celui qu'une version précédente aurait laissé.
 */
object BriefScheduler {
    private const val PREFS = "jeffrey_brief"
    private const val REQ = 5051

    fun enabled(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("enabled", true)

    fun setEnabled(context: Context, on: Boolean) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("enabled", on).apply()
    }

    /** Retire l'ancien réveil du brief (même PendingIntent que les versions avant v3.148.0). */
    fun cancel(context: Context) {
        val pi = PendingIntent.getBroadcast(
            context, REQ, Intent(context, BriefAlarmReceiver::class.java),
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
        ) ?: return
        context.getSystemService(AlarmManager::class.java).cancel(pi)
        pi.cancel()
        Log.i("JeffreyBrief", "ancien réveil du brief retiré")
    }
}
