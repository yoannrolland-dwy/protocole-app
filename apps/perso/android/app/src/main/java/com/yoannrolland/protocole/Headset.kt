package com.yoannrolland.protocole

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager

// Sorti de JeffreyVoice.kt le 20/12/2026 (voix de Jeffrey retirée de PROTOCOLE), logique inchangée.
/** Casque connecté (filaire USB-C, jack, Bluetooth) — règle unique pour le minuteur de repos
 *  (RestAudioService) et les signaux vers l'appli JEFFREY (JeffreySignal). Détecte un casque CONNECTÉ, pas porté. */
object Headset {
    private val TYPES = setOf(
        // Pas de prise jack sur ce téléphone : un casque filaire y est vu en USB (constaté le 29/07/2026).
        AudioDeviceInfo.TYPE_WIRED_HEADSET,
        AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
        AudioDeviceInfo.TYPE_USB_HEADSET,
        AudioDeviceInfo.TYPE_USB_DEVICE,
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
        AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
    )

    fun connected(context: Context): AudioDeviceInfo? {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return null
        return am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).firstOrNull { it.type in TYPES }
    }
}
