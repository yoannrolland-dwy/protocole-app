package com.yoannrolland.protocole

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/**
 * Pont JEFFREY, étape G2 (05/11/2026, décision de Yoann : « secours seulement »). Cadrage :
 * jeffrey-app, docs/cadrage/ETAPE_G_PONT_PROTOCOLE.md.
 *
 * Au moment du brief (genou noté le matin), l'app prévient l'appli JEFFREY par une diffusion
 * explicite, protégée par la permission `PROTOCOLE_SIGNAL` que JEFFREY déclare (niveau signature).
 * JEFFREY confirme par l'opération `brief_fait` du pont (JeffreyBridgeService) avant de parler.
 * Sans confirmation dans la minute, PROTOCOLE fait son brief : l'app s'en charge si elle est à
 * l'écran, sinon le contrôle de la minute (réveil exact, BriefSignalCheckReceiver) lance la page
 * sans écran (`brief.html?mode=signal`). Toute la décision reste en JavaScript (core/coach/brief.js).
 * Le signal ne porte que la date et les noms des données manquantes, jamais une valeur.
 */
object JeffreySignal {
    private const val TAG = "JeffreySignal"
    const val JEFFREY = "fr.yrolland.jeffrey"
    const val PERMISSION = "fr.yrolland.jeffrey.permission.PROTOCOLE_SIGNAL"
    const val ACTION = "fr.yrolland.jeffrey.action.PROTOCOLE_BRIEF_READY"
    private const val RECEIVER = "fr.yrolland.jeffrey.protocole.BriefSignalReceiver"
    private const val REQ = 5056
    // Une minute pour JEFFREY, plus une marge : la page relit l'état et ne fait rien s'il a confirmé.
    private const val CHECK_DELAY_MS = 62_000L

    private fun intent(json: String) = Intent(ACTION)
        .setPackage(JEFFREY)
        .setComponent(ComponentName(JEFFREY, RECEIVER))
        .putExtra("json", json)

    /** JEFFREY installé, avec son récepteur, et la permission accordée à PROTOCOLE. */
    fun available(context: Context): Boolean {
        val pm = context.packageManager
        val installed = try { pm.getPackageInfo(JEFFREY, 0); true } catch (e: PackageManager.NameNotFoundException) { false }
        if (!installed) return false
        if (context.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED) return false
        return pm.queryBroadcastReceivers(intent("{}"), 0).isNotEmpty()
    }

    /** Envoie le signal → true s'il est parti. `check` : programme le contrôle de la minute. */
    fun send(context: Context, json: String, check: Boolean): Boolean {
        if (!available(context)) {
            Log.i(TAG, "JEFFREY injoignable : brief de PROTOCOLE")
            return false
        }
        return try {
            // Composant explicite ; c'est le récepteur de JEFFREY qui exige PROTOCOLE_SIGNAL de l'expéditeur.
            context.sendBroadcast(intent(json))
            if (check) scheduleCheck(context)
            Log.i(TAG, if (check) "signal envoyé, contrôle dans une minute" else "signal d'essai envoyé")
            true
        } catch (e: Exception) {
            Log.w(TAG, "signal refusé : ${e.javaClass.simpleName}")
            false
        }
    }

    // Record coché à l'écran (13/11/2026, choix de Yoann : « le mélange des deux, seulement casque
    // branché ») : JEFFREY félicite, phrase générale puis détail. Même permission que le brief.
    const val ACTION_RECORD = "fr.yrolland.jeffrey.action.PROTOCOLE_RECORD"
    private const val RECORD_RECEIVER = "fr.yrolland.jeffrey.protocole.RecordSignalReceiver"

    // Fin d'exercice et compte rendu de séance (17/11/2026, cadrage TENDANCE_EXERCICE_COMPTE_RENDU) :
    // mêmes règles que le record (casque, permission, diffusion explicite).
    const val ACTION_EXERCISE = "fr.yrolland.jeffrey.action.PROTOCOLE_EXERCICE"
    private const val EXERCISE_RECEIVER = "fr.yrolland.jeffrey.protocole.ExerciseSignalReceiver"
    const val ACTION_SESSION = "fr.yrolland.jeffrey.action.PROTOCOLE_SEANCE"
    private const val SESSION_RECEIVER = "fr.yrolland.jeffrey.protocole.SessionSignalReceiver"

    // Genou au rouge (11/12/2026, lot 2 de la proactivité de Jeffrey, contrat
    // docs/suivi-jeffrey/2026-12-11-proactivite-sante-rythme.md) : même permission, diffusion
    // explicite, mais envoyée AUSSI SANS CASQUE (JEFFREY fait alors un signe muet, scénario S36).
    const val ACTION_SANTE = "fr.yrolland.jeffrey.action.PROTOCOLE_SANTE"
    private const val SANTE_RECEIVER = "fr.yrolland.jeffrey.protocole.SanteSignalReceiver"

    private fun signalIntent(action: String, receiver: String, json: String) = Intent(action)
        .setPackage(JEFFREY)
        .setComponent(ComponentName(JEFFREY, receiver))
        .putExtra("json", json)

    /**
     * → "envoye", ou la raison de ne pas envoyer : "sans_casque", "jeffrey_absent" (appli absente,
     * permission refusée ou récepteur pas encore installé). Le casque est vérifié ici, au moment
     * même : sans lui, JEFFREY n'est pas réveillé du tout. `needHeadset = false` (signal de santé) :
     * envoyé casque branché ou non.
     */
    private fun send(context: Context, action: String, receiver: String, json: String, label: String, needHeadset: Boolean = true): String {
        if (needHeadset && Headset.connected(context) == null) return "sans_casque"
        val pm = context.packageManager
        val installed = try { pm.getPackageInfo(JEFFREY, 0); true } catch (e: PackageManager.NameNotFoundException) { false }
        if (!installed || context.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED ||
            pm.queryBroadcastReceivers(signalIntent(action, receiver, "{}"), 0).isEmpty()) return "jeffrey_absent"
        return try {
            context.sendBroadcast(signalIntent(action, receiver, json))
            Log.i(TAG, "$label signalé à JEFFREY")
            "envoye"
        } catch (e: Exception) {
            Log.w(TAG, "signal ($label) refusé : ${e.javaClass.simpleName}")
            "jeffrey_absent"
        }
    }

    fun sendRecord(context: Context, json: String): String = send(context, ACTION_RECORD, RECORD_RECEIVER, json, "record")
    fun sendExercise(context: Context, json: String): String = send(context, ACTION_EXERCISE, EXERCISE_RECEIVER, json, "fin d'exercice")
    fun sendSession(context: Context, json: String): String = send(context, ACTION_SESSION, SESSION_RECEIVER, json, "compte rendu")
    fun sendSante(context: Context, json: String): String = send(context, ACTION_SANTE, SANTE_RECEIVER, json, "genou au rouge", needHeadset = false)

    /**
     * Signal de santé d'essai (SanteSignalTestReceiver) : mêmes champs que le vrai, valeurs
     * inventées, date du jour, `essai: true`. `douleur` : 0 à 10 (défaut 7) ; `baseOk` : revenu à
     * la base (défaut vrai). `zone` (24/12/2026) : genou (défaut), dos, achille ou coude ; ces trois-là n'ont
     * pas de retour à la base. Rien n'est lu ni écrit dans les données de PROTOCOLE.
     */
    fun santeTestJson(douleur: Int?, baseOk: Boolean?, today: LocalDate = LocalDate.now(), heure: String = java.time.LocalTime.now().toString().take(5), zone: String = "genou"): String {
        if (zone != "genou") return zoneTestJson(zone, (douleur ?: 7).coerceIn(0, 10), today, heure)
        val p = (douleur ?: 7).coerceIn(0, 10)
        val ok = baseOk ?: true
        val raison = if (!ok) "pas revenu à la base sous 24 h" else "douleur $p/10"
        fun avoid(type: String) = JSONArray().put(JSONObject().put("type", type).put("raison", "Genou : $raison. Bas du corps à suspendre (essai)."))
        return JSONObject()
            .put("date", today.toString()).put("heure", heure).put("zone", "genou")
            .put("douleur", p).put("base_ok", ok)
            .put("douleur_precedente_du_jour", JSONObject.NULL).put("base_ok_precedente_du_jour", JSONObject.NULL)
            .put("etat", "rouge").put("raison", raison)
            .put("consequence", JSONObject()
                .put("aujourdhui", JSONObject().put("date", today.toString()).put("a_eviter", avoid("Lower A")))
                .put("demain", JSONObject().put("date", today.plusDays(1).toString()).put("a_eviter", avoid("Lower B"))))
            .put("essai", true)
            .toString()
    }

    /** Essai pour le dos, l'Achille ou le coude : mêmes champs que painHealthSignals (bridgePains.js). */
    private fun zoneTestJson(zone: String, p: Int, today: LocalDate, heure: String): String {
        val avoid = JSONArray().put(JSONObject().put("type", if (zone == "coude") "Escalade" else "Basket").put("raison", "Déconseillé aujourd'hui (essai)."))
        return JSONObject()
            .put("date", today.toString()).put("heure", heure).put("zone", zone)
            .put("douleur", p).put("douleur_precedente_du_jour", JSONObject.NULL)
            .put("etat", "rouge").put("raison", "douleur $p/10")
            .put("consequence", JSONObject()
                .put("aujourdhui", JSONObject().put("date", today.toString()).put("a_eviter", avoid))
                .put("demain", JSONObject().put("date", today.plusDays(1).toString()).put("a_eviter", JSONArray())))
            .put("essai", true)
            .toString()
    }

    private fun checkIntent(context: Context, flags: Int) = PendingIntent.getBroadcast(
        context, REQ, Intent(context, BriefSignalCheckReceiver::class.java), flags or PendingIntent.FLAG_IMMUTABLE,
    )

    private fun scheduleCheck(context: Context) {
        val am = context.getSystemService(AlarmManager::class.java)
        val pi = checkIntent(context, PendingIntent.FLAG_UPDATE_CURRENT) ?: return
        val at = SystemClock.elapsedRealtime() + CHECK_DELAY_MS
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
        else am.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, pi)
    }

    /** Signal d'essai (BriefSignalTestReceiver) : date du jour, `essai: true` ; `brief_fait` le
     *  confirme sans rien marquer, et aucun contrôle de la minute n'est programmé. */
    fun testJson(manque: String?): String {
        val list = runCatching { JSONArray(manque ?: "[]") }.getOrDefault(JSONArray())
        return JSONObject().put("date", LocalDate.now().toString()).put("manque", list).put("essai", true).toString()
    }
}

/** L'app est-elle à l'écran ? (MainActivity, onResume / onPause.) À l'écran, l'app gère elle-même
 *  la minute d'attente et le brief de secours. */
object AppVisibility {
    @JvmStatic @Volatile var resumed = false
}

/** Contrôle de la minute après le signal (non exporté) : app à l'écran → rien (elle s'en charge) ;
 *  sinon la page sans écran décide (JEFFREY a confirmé → copie du matin ; sinon brief de secours). */
class BriefSignalCheckReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (AppVisibility.resumed) return
        val pending = goAsync()
        BriefRunner.runSignalCheck(context) { pending.finish() }
    }
}

/**
 * Essai du signal sans toucher au vrai brief (05/11/2026, pour la session JEFFREY) :
 *   adb shell am broadcast -n com.yoannrolland.protocole/.BriefSignalTestReceiver [--es manque '["pesée"]']
 * Exporté mais réservé au shell d'adb (permission DUMP, que seuls le système et adb détiennent).
 * Envoie le signal avec `essai: true` ; aucun contrôle de la minute, aucun brief de secours.
 */
class BriefSignalTestReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        JeffreySignal.send(context, JeffreySignal.testJson(intent.getStringExtra("manque")), check = false)
    }
}

/**
 * Essai du signal de santé (11/12/2026, pour la session JEFFREY), sans toucher au journal du genou :
 *   adb shell am broadcast -n com.yoannrolland.protocole/.SanteSignalTestReceiver [--es zone dos] [--ei douleur 8] [--ez base_ok false]
 * Exporté mais réservé au shell d'adb (permission DUMP). Envoie le signal `essai: true`, casque
 * branché ou non, comme le vrai.
 */
class SanteSignalTestReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val douleur = if (intent.hasExtra("douleur")) intent.getIntExtra("douleur", 7) else null
        val baseOk = if (intent.hasExtra("base_ok")) intent.getBooleanExtra("base_ok", true) else null
        val zone = intent.getStringExtra("zone")?.takeIf { it in setOf("dos", "achille", "coude") } ?: "genou"
        val r = JeffreySignal.sendSante(context, JeffreySignal.santeTestJson(douleur, baseOk, zone = zone))
        Log.i("JeffreySignal", "signal de santé d'essai : $r")
    }
}
