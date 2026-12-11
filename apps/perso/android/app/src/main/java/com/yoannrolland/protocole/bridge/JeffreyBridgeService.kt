package com.yoannrolland.protocole.bridge

import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.RemoteException
import android.os.SystemClock
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import com.yoannrolland.protocole.BriefService
import com.yoannrolland.protocole.WidgetStepsRefresher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.LocalDate
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Pont privé PROTOCOLE → JEFFREY, étape G1 (lecture seule, 05/11/2026). Cadrage et contrat :
 * jeffrey-app, docs/cadrage/ETAPE_G_PONT_PROTOCOLE.md (§6).
 *
 * Service lié, exporté, protégé par la permission `JEFFREY_BRIDGE` (niveau signature : seule une
 * appli signée par la même clé peut se lier). Échange par `Messenger` :
 * - question (`what` = 1) : Bundle { op, id, json } ; `replyTo` obligatoire ;
 * - réponse (`what` = 2) : Bundle { id, ok, json } ou { id, ok = false, erreur } — un code court
 *   (occupe, inconnu, delai, ia_absente, ia_echec, interne, trop_long, restauration), jamais un texte technique
 *   ni une donnée. Réponse de 200 000 caractères au plus (sinon `trop_long`).
 * Opérations : `version`, `lire` (20 s), `analyse` (90 s) — G1 ; `brief_fait` (20 s) — G2 ; `agir` (20 s) — G3 ;
 * `contexte_vu` (20 s) et `verser` (90 s) — 28/11/2026 (BridgeOps).
 * Une seule requête à la fois
 * (sinon `occupe`). Tout le calcul se fait en JavaScript, dans la page sans écran `bridge.html`
 * (même origine que l'app, donc même stockage, même code `packages/core`).
 */
/** Qui a le droit d'appeler le pont : l'appli JEFFREY, signée comme PROTOCOLE. Pur (testé). */
object BridgeCaller {
    const val JEFFREY_PACKAGE = "fr.yrolland.jeffrey"
    fun allowed(packages: Array<String>?, sameSignature: Boolean): Boolean =
        sameSignature && packages != null && packages.contains(JEFFREY_PACKAGE)
}

/**
 * Pas du jour relus pour le pont (28/11/2026) : quand JEFFREY demande une lecture qui porte les pas
 * d'aujourd'hui, le service relit Health Connect juste avant de lancer la page (même lecture que le
 * widget et la montre, WidgetStepsRefresher.readTodaySteps), au plus READ_MS. Trop lent, refusé ou
 * en erreur : la page répond avec le chiffre rangé, comme avant. Pur (testé).
 */
object BridgeSteps {
    const val READ_MS = 2_500L
    private val SUBJECTS = setOf("forme", "brief", "point", "bilan")

    /** Vrai si la réponse à cette question porte les pas d'aujourd'hui (`today` = AAAA-MM-JJ).
     *  Jamais pour agir, version, brief_fait, la séance, un jour passé ou une période sans aujourd'hui. */
    fun wanted(op: String, json: String, today: String): Boolean {
        if (op == "analyse") return true
        if (op != "lire") return false
        val q = runCatching { JSONObject(json) }.getOrNull() ?: return false
        return when (q.optString("sujet")) {
            in SUBJECTS -> true
            "jour" -> q.isNull("date") || q.optString("date").let { it.isEmpty() || it == today }
            "periode" -> {
                val du = if (q.isNull("du")) "" else q.optString("du")
                val au = if (q.isNull("au")) "" else q.optString("au")
                du.isNotEmpty() && au.isNotEmpty() && du <= today && today <= au
            }
            else -> false
        }
    }

    /** Délai laissé à la page : la relecture est prise sur le délai de l'opération, jamais en plus
     *  (JEFFREY attend 20 s une lecture). */
    fun pageTimeout(totalMs: Long, spentMs: Long): Long = (totalMs - spentMs.coerceAtLeast(0L)).coerceAtLeast(0L)
}

/**
 * Opérations acceptées et délai laissé à chacune (pur, testé). `contexte_vu` et `verser` : 28/11/2026
 * (contexte permanent et carnet de bord du coach ; contrat
 * docs/suivi-jeffrey/2026-11-28-pont-contexte-carnet.md). Un appel à l'IA (`analyse`, `verser`) a
 * 90 s, le reste 20 s.
 */
object BridgeOps {
    val OPS = setOf("version", "lire", "analyse", "brief_fait", "agir", "contexte_vu", "verser")
    const val LIRE_MS = 20_000L
    const val IA_MS = 90_000L
    fun limitMs(op: String): Long = if (op == "analyse" || op == "verser") IA_MS else LIRE_MS
}

class JeffreyBridgeService : Service() {
    companion object {
        const val MSG_QUESTION = 1
        const val MSG_REPONSE = 2
        private const val TAG = "JeffreyBridge"
        private val OPS = BridgeOps.OPS
        // Limite du Binder : au-delà, `trop_long` plutôt qu'une transaction qui échoue.
        private const val MAX_CHARS = 200_000
    }

    private var busy = false // fil principal seulement

    private val messenger = Messenger(object : Handler(Looper.getMainLooper()) {
        override fun handleMessage(msg: Message) = onQuestion(msg)
    })

    override fun onBind(intent: Intent?): IBinder = messenger.binder

    private fun onQuestion(msg: Message) {
        val to = msg.replyTo ?: return
        // Deuxième et troisième verrous après la permission signature : l'appelant doit être signé
        // comme nous ET être l'appli JEFFREY (audit du 10/11/2026, point 18 : toute appli signée par
        // la clé du Mac passait, une autre appli de développement est installée sur le téléphone).
        val sameSignature = packageManager.checkSignatures(msg.sendingUid, android.os.Process.myUid()) == PackageManager.SIGNATURE_MATCH
        if (!BridgeCaller.allowed(packageManager.getPackagesForUid(msg.sendingUid), sameSignature)) {
            Log.w(TAG, "appelant refusé")
            return
        }
        val data = msg.data
        val id = data.getString("id") ?: ""
        val op = data.getString("op") ?: ""
        val json = data.getString("json") ?: "{}"
        if (msg.what != MSG_QUESTION || op !in OPS) return reply(to, id, null, "inconnu")
        if (busy) return reply(to, id, null, "occupe")
        busy = true
        val t0 = SystemClock.elapsedRealtime()
        // Date prise AVANT la relecture : si minuit passe pendant, la page écarte le chiffre.
        val today = LocalDate.now().toString()
        if (!BridgeSteps.wanted(op, json, today)) return startPage(to, id, op, json, null, t0)
        // Pas du jour relus dans Health Connect, au plus READ_MS ; le premier des deux (lecture finie
        // ou délai) lance la page, une seule fois, sur le fil principal.
        val main = Handler(Looper.getMainLooper())
        val started = AtomicBoolean(false)
        val go: (JSONObject?) -> Unit = { pas ->
            if (started.compareAndSet(false, true)) main.post {
                // Journal : relus ou non, et la durée. Jamais le chiffre.
                Log.i(TAG, "pas ${if (pas != null) "relus" else "non relus"} en ${SystemClock.elapsedRealtime() - t0} ms")
                startPage(to, id, op, json, pas, t0)
            }
        }
        val job = CoroutineScope(Dispatchers.IO).launch {
            val n = try { WidgetStepsRefresher.readTodaySteps(applicationContext) } catch (e: Exception) { null }
            go(n?.let { JSONObject().put("date", today).put("count", it) })
        }
        main.postDelayed({ job.cancel(); go(null) }, BridgeSteps.READ_MS)
    }

    /** Lance la page pour la question ; `pas` = { date, count } relus à l'instant, ou null. */
    private fun startPage(to: Messenger, id: String, op: String, json: String, pas: JSONObject?, t0: Long) {
        val limit = BridgeOps.limitMs(op)
        val timeout = BridgeSteps.pageTimeout(limit, SystemClock.elapsedRealtime() - t0)
        BridgePage.run(applicationContext, op, json, timeout, pas) { result ->
            busy = false
            // G3 : la page a pu écrire (agir, analyse, brief_fait) ; l'app ouverte relit ses données.
            com.yoannrolland.protocole.ExternalWrites.notifyApp()
            val r = runCatching { JSONObject(result) }.getOrNull()
            val ok = r?.optBoolean("ok") == true
            val code = if (ok) null else (r?.optString("erreur")?.ifEmpty { null } ?: "interne")
            // Journal : opération, issue, durée. Jamais le contenu.
            Log.i(TAG, "$op → ${code ?: "ok"} en ${SystemClock.elapsedRealtime() - t0} ms")
            val out = if (ok) r?.opt("json")?.toString() ?: "{}" else null
            if (out != null && out.length > MAX_CHARS) reply(to, id, null, "trop_long") else reply(to, id, out, code)
        }
    }

    private fun reply(to: Messenger, id: String, json: String?, erreur: String?) {
        val m = Message.obtain(null, MSG_REPONSE)
        m.data = Bundle().apply {
            putString("id", id)
            putBoolean("ok", erreur == null)
            if (erreur == null) putString("json", json ?: "{}") else putString("erreur", erreur)
        }
        try { to.send(m) } catch (e: RemoteException) { Log.w(TAG, "client parti avant la réponse") }
    }
}

/**
 * Page sans écran `bridge.html`, une requête à la fois (même mécanisme que BriefRunner : WebView
 * jamais affichée, fichiers de l'app servis depuis assets/public à l'origine https://localhost).
 * `done` reçoit le JSON rendu par la page ({ ok, json } / { ok: false, erreur }), sur le fil
 * principal, une seule fois (délai dépassé = `delai`).
 */
object BridgePage {
    private const val TAG = "JeffreyBridge"
    private val pool = Executors.newCachedThreadPool()

    fun run(context: Context, op: String, json: String, timeoutMs: Long, pas: JSONObject? = null, done: (String) -> Unit) {
        val handler = Handler(Looper.getMainLooper())
        handler.post { start(context, handler, op, json, timeoutMs, pas, done) }
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    private fun start(context: Context, handler: Handler, op: String, json: String, timeoutMs: Long, pas: JSONObject?, done: (String) -> Unit) {
        val finished = AtomicBoolean(false)
        val web = WebView(context)
        // Ticket du service pour l'analyse (point 16) : rendu à la fin, jamais l'arrêt d'un autre usage.
        val keepAlive = java.util.concurrent.atomic.AtomicReference<Long?>(null)
        val complete: (String) -> Unit = { result ->
            if (finished.compareAndSet(false, true)) {
                handler.post {
                    web.destroy()
                    com.yoannrolland.protocole.BriefServiceLease.release(context, keepAlive.getAndSet(null))
                    done(result)
                }
            }
        }
        handler.postDelayed({ complete("{\"ok\":false,\"erreur\":\"delai\"}") }, timeoutMs)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.addJavascriptInterface(PageInterface(context, handler, web, op, json, pas, finished, keepAlive, complete), "JeffreyBridgePage")
        web.webViewClient = object : WebViewClient() {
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
        web.loadUrl("https://localhost/bridge.html")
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

    /** Ce que la page voit sous `window.JeffreyBridgePage`. */
    private class PageInterface(
        private val context: Context, private val handler: Handler, private val web: WebView,
        private val op: String, private val json: String, private val pas: JSONObject?, private val finished: AtomicBoolean,
        private val keepAlive: java.util.concurrent.atomic.AtomicReference<Long?>, private val complete: (String) -> Unit,
    ) {
        /** { op, json, pas? } : `pas` = pas du jour relus par le service (28/11/2026), à part de la
         *  question de JEFFREY (`json`). */
        @JavascriptInterface fun request(): String =
            JSONObject().put("op", op).put("json", json).apply { if (pas != null) put("pas", pas) }.toString()

        @JavascriptInterface fun finish(result: String) = complete(result)

        /** G4-C3 : repos lancé à la voix. `json` = { endAt, label, voice?, quiet? } ; endAt null = arrêter.
         *  `quiet` (06/11/2026) : bip seul à la fin, sans priorité audio ni phrase (JEFFREY parle). */
        @JavascriptInterface fun restAlarm(json: String) {
            try {
                val o = JSONObject(json)
                if (o.isNull("endAt")) com.yoannrolland.protocole.RestTimerPlugin.cancelFromBridge(context)
                else com.yoannrolland.protocole.RestTimerPlugin.scheduleFromBridge(
                    context, o.getLong("endAt"), o.optString("label"), if (o.isNull("voice")) null else o.optJSONObject("voice")?.toString(),
                    o.optBoolean("quiet", false),
                )
            } catch (e: Exception) {
                Log.w(TAG, "repos non programmé : ${e.javaClass.simpleName}")
            }
        }

        /** 11/12/2026 : genou au rouge après une douleur notée par JEFFREY (agir) → signal de santé. */
        @JavascriptInterface fun signalSante(json: String) {
            com.yoannrolland.protocole.JeffreySignal.sendSante(context, json)
        }

        /** G3 : réglage « brief du matin » Activé / Désactivé (genou noté par JEFFREY). */
        @JavascriptInterface fun briefEnabled(): Boolean = com.yoannrolland.protocole.BriefScheduler.enabled(context)

        /** Analyse : service au premier plan le temps de l'appel (réseau en économie
         *  d'énergie). Refusé par Android : on continue sans, l'appli JEFFREY est au premier plan. */
        @JavascriptInterface fun keepAlive() {
            if (keepAlive.get() != null) return
            keepAlive.set(com.yoannrolland.protocole.BriefServiceLease.acquire(context, "Jeffrey prépare votre analyse, Monsieur."))
        }

        /** POST relayé (LiteLLM ne répond pas au CORS) ; la réponse revient entière à la page. */
        @JavascriptInterface fun http(id: String, url: String, headersJson: String, body: String) {
            pool.execute {
                var status = -1
                var text = ""
                try {
                    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"; doOutput = true; connectTimeout = 15_000; readTimeout = 85_000
                        val h = JSONObject(headersJson)
                        h.keys().forEach { setRequestProperty(it, h.getString(it)) }
                    }
                    conn.outputStream.use { it.write(body.toByteArray()) }
                    status = conn.responseCode
                    text = (if (status in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
                    conn.disconnect()
                } catch (e: Exception) {
                    Log.w(TAG, "http : ${e.javaClass.simpleName}")
                    text = "erreur réseau"
                }
                handler.post {
                    if (!finished.get()) web.evaluateJavascript("window.__briefHttpDone(${JSONObject.quote(id)}, $status, ${JSONObject.quote(text)})", null)
                }
            }
        }
    }
}
