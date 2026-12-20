package com.yoannrolland.protocole

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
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
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Page sans écran de PROTOCOLE (chantier J, architecture validée par J0, voir ROADMAP.md) : la page
 * `brief.html` de l'app, chargée dans une WebView jamais affichée, à la même origine que l'app
 * (https://localhost, donc même stockage). Toute la logique reste en JavaScript (briefPage.js).
 *
 * Depuis le 20/12/2026 (v3.217.0, décision de Yoann : « tout retirer »), elle ne sert plus qu'aux
 * sauvegardes sur le serveur (14 h et 23 h, et la copie du matin après le signal envoyé à JEFFREY).
 * Plus de réponse depuis une notification, plus de voix, plus de brief écrit par PROTOCOLE.
 */
object BriefRunner {
    private const val TAG = "JeffreyBrief"
    const val CHANNEL = "jeffrey"
    // Ancienne notification de conversation (retirée le 20/12/2026) : effacée au lancement (cleanup).
    const val NOTIF_ID = 5050
    // Service au premier plan (BriefService) : identifiant à part.
    const val SERVICE_NOTIF_ID = 5052
    // Un réveil en arrière-plan dispose d'environ une minute (goAsync) : on rend la main avant.
    private const val TIMEOUT_MS = 55_000L

    /** Sauvegarde sur le serveur (02/11/2026, réveils de 14 h et 23 h) : la page exporte les
     *  données et les envoie (`?mode=backup`), sans notification à afficher. */
    fun runBackup(context: Context, slot: String, done: () -> Unit) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Main).launch { startPage(app, "mode=backup&slot=${java.net.URLEncoder.encode(slot, "UTF-8")}", done) }
    }

    /** G2 (05/11/2026) : une minute après le signal envoyé à JEFFREY, app quittée. La page relit
     *  l'état (`?mode=signal`) et envoie la copie du matin, que JEFFREY ait confirmé ou non. */
    fun runSignalCheck(context: Context, done: () -> Unit) {
        val app = context.applicationContext
        CoroutineScope(Dispatchers.Main).launch { startPage(app, "mode=signal", done) }
    }

    /**
     * Ménage du 20/12/2026 (appelé au lancement de l'app, BriefPlugin.cancelAlarm) : retire ce que la
     * conversation et la voix de Jeffrey laissaient sur le téléphone — notification, fil gardé pour
     * « Écouter » et « Répondre », réglages et cache audio de la voix. Sans effet s'il n'y a rien.
     */
    fun cleanupOldJeffrey(context: Context) {
        runCatching { NotificationManagerCompat.from(context).cancel(NOTIF_ID) }
        for (prefs in listOf("jeffrey_thread", "jeffrey_voice")) {
            runCatching { context.getSharedPreferences(prefs, Context.MODE_PRIVATE).edit().clear().apply() }
        }
        runCatching { File(context.filesDir, "jeffrey-voice").takeIf { it.exists() }?.deleteRecursively() }
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    private fun startPage(context: Context, query: String, done: () -> Unit) {
        val handler = Handler(Looper.getMainLooper())
        val finished = AtomicBoolean(false)
        val web = WebView(context)
        // Ticket du service pour CETTE page : jamais l'arrêt d'une autre (point 16).
        val held = java.util.concurrent.atomic.AtomicReference<Long?>(null)
        val finish: (String) -> Unit = { json ->
            if (finished.compareAndSet(false, true)) {
                handler.post {
                    // Jamais le contenu dans le journal (audit, point 21) : seulement l'erreur.
                    runCatching { JSONObject(json).optString("error").takeIf { it.isNotEmpty() }?.let { Log.w(TAG, "page : $it") } }
                        .onFailure { Log.e(TAG, "résultat : ${it.javaClass.simpleName}") }
                    web.destroy()
                    // G3 : la page a écrit (marqueur de sauvegarde) : l'app ouverte relit ses données.
                    ExternalWrites.notifyApp()
                    BriefServiceLease.release(context, held.getAndSet(null))
                    done()
                }
            }
        }
        handler.postDelayed({ finish("{\"error\":\"délai dépassé\"}") }, TIMEOUT_MS)

        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.addJavascriptInterface(Bridge(context, web, handler, finish, held), "BriefBridge")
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

    fun ensureChannel(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Jeffrey", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Sauvegardes de PROTOCOLE en arrière-plan"
            })
        }
    }

    /** Repli quand le service au premier plan ne démarre pas : simple notification silencieuse le
     *  temps de la sauvegarde. Un tap ouvre l'app. */
    private fun postProgress(context: Context, text: String) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
        ensureChannel(context)
        val open = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pi = PendingIntent.getActivity(context, NOTIF_ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("PROTOCOLE")
            .setContentText(text)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setTimeoutAfter(TIMEOUT_MS)
            .setSilent(true)
            .build()
        try { NotificationManagerCompat.from(context).notify(NOTIF_ID, n) } catch (e: SecurityException) { Log.w(TAG, "notification", e) }
    }

    /** Pont exposé à la page sous `window.BriefBridge`. */
    private class Bridge(
        private val context: Context, private val web: WebView,
        private val handler: Handler, private val onFinish: (String) -> Unit,
        private val held: java.util.concurrent.atomic.AtomicReference<Long?>,
    ) {
        // Service au premier plan le temps de l'envoi (BriefService : rend le réseau quand
        // l'économie d'énergie le coupe aux apps en arrière-plan). Repli : simple notification.
        // Un ticket par page (point 16) : un second appel ne fait que changer le texte.
        @JavascriptInterface fun preparing(text: String) {
            val ok = if (held.get() != null) BriefServiceLease.update(context, text)
                else BriefServiceLease.acquire(context, text)?.also { held.set(it) } != null
            if (!ok) postProgress(context, text)
        }

        @JavascriptInterface fun finish(json: String) = onFinish(json)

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
