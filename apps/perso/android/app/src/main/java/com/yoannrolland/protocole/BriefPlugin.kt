package com.yoannrolland.protocole

import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Brief du matin vu depuis l'app (J4.1) : poster la notification de Jeffrey, activer/désactiver
 * depuis les Réglages. Depuis le 01/11/2026 (v3.148.0), plus aucun réveil : le brief part dans
 * l'app quand Monsieur note son genou ; `cancelAlarm` retire un réveil laissé par une ancienne version.
 */
@CapacitorPlugin(name = "Brief")
class BriefPlugin : Plugin() {

    @PluginMethod
    fun cancelAlarm(call: PluginCall) {
        BriefScheduler.cancel(context)
        call.resolve()
    }

    /** Brief écrit par l'app ouverte (30/10/2026) : la notification part quand même, sans bruit
     *  (Monsieur a l'app sous les yeux). `spec` : conversation façon messagerie avec ses boutons
     *  (J4.3, BriefRunner.postThread) ; à défaut, `text` seul. Un tap ouvre la conversation. */
    @PluginMethod
    fun post(call: PluginCall) {
        val spec = call.getString("spec")
        if (spec != null) BriefRunner.postThread(context, spec, alert = false)
        else BriefRunner.post(context, call.getString("text") ?: return call.reject("texte manquant"), alert = false)
        call.resolve()
    }

    @PluginMethod
    fun cancelNotification(call: PluginCall) {
        NotificationManagerCompat.from(context).cancel(BriefRunner.NOTIF_ID)
        call.resolve()
    }

    @PluginMethod
    fun setEnabled(call: PluginCall) {
        BriefScheduler.setEnabled(context, call.getBoolean("enabled", true) == true)
        call.resolve()
    }

    /** G2 : prévient JEFFREY que le brief est prêt (`json` = { date, manque }) → { sent }. */
    @PluginMethod
    fun signalJeffrey(call: PluginCall) {
        val json = call.getString("json") ?: return call.reject("json manquant")
        call.resolve(JSObject().put("sent", JeffreySignal.send(context, json, check = true)))
    }

    /** Record coché à l'écran (13/11/2026) : `json` = recordPayload → { sent, raison }. */
    @PluginMethod
    fun signalRecord(call: PluginCall) {
        val json = call.getString("json") ?: return call.reject("json manquant")
        val r = JeffreySignal.sendRecord(context, json)
        call.resolve(JSObject().put("sent", r == "envoye").put("raison", r))
    }

    /** Fin d'exercice cochée à l'écran (17/11/2026) → { sent, raison }. */
    @PluginMethod
    fun signalExercise(call: PluginCall) {
        val json = call.getString("json") ?: return call.reject("json manquant")
        val r = JeffreySignal.sendExercise(context, json)
        call.resolve(JSObject().put("sent", r == "envoye").put("raison", r))
    }

    /** Compte rendu de séance à l'enregistrement (17/11/2026) → { sent, raison }. */
    @PluginMethod
    fun signalSession(call: PluginCall) {
        val json = call.getString("json") ?: return call.reject("json manquant")
        val r = JeffreySignal.sendSession(context, json)
        call.resolve(JSObject().put("sent", r == "envoye").put("raison", r))
    }

    /** Genou au rouge (11/12/2026) → { sent, raison } ; envoyé même sans casque. */
    @PluginMethod
    fun signalSante(call: PluginCall) {
        val json = call.getString("json") ?: return call.reject("json manquant")
        val r = JeffreySignal.sendSante(context, json)
        call.resolve(JSObject().put("sent", r == "envoye").put("raison", r))
    }

    @PluginMethod
    fun isEnabled(call: PluginCall) {
        call.resolve(JSObject().put("enabled", BriefScheduler.enabled(context)))
    }
}
