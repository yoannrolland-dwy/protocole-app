package com.yoannrolland.protocole

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Signal de santé d'essai (11/12/2026) : mêmes champs que le vrai (santeSignal.js), `essai: true`. */
class SanteSignalUnitTest {
    private val day = LocalDate.of(2026, 12, 11)

    @Test fun essaiParDefautGenouRougeASeptAvecLaConsequence() {
        val o = JSONObject(JeffreySignal.santeTestJson(null, null, day, "15:00"))
        for (k in listOf("date", "heure", "zone", "douleur", "base_ok", "douleur_precedente_du_jour",
            "base_ok_precedente_du_jour", "etat", "raison", "consequence", "essai")) assertTrue(k, o.has(k))
        assertEquals("2026-12-11", o.getString("date"))
        assertEquals("genou", o.getString("zone"))
        assertEquals(7, o.getInt("douleur"))
        assertEquals("rouge", o.getString("etat"))
        assertEquals("douleur 7/10", o.getString("raison"))
        assertTrue(o.getBoolean("essai"))
        assertTrue(o.isNull("douleur_precedente_du_jour"))
        assertEquals("2026-12-12", o.getJSONObject("consequence").getJSONObject("demain").getString("date"))
        assertEquals(1, o.getJSONObject("consequence").getJSONObject("aujourdhui").getJSONArray("a_eviter").length())
    }

    @Test fun pasRevenuALaBaseEtDouleurBornee() {
        val o = JSONObject(JeffreySignal.santeTestJson(15, false, day, "09:00"))
        assertEquals(10, o.getInt("douleur"))
        assertEquals(false, o.getBoolean("base_ok"))
        assertEquals("pas revenu à la base sous 24 h", o.getString("raison"))
    }

    @Test fun autreZoneSansRetourALaBase() {
        val o = JSONObject(JeffreySignal.santeTestJson(8, null, day, "15:00", "coude"))
        assertEquals("coude", o.getString("zone"))
        assertEquals("douleur 8/10", o.getString("raison"))
        assertTrue(!o.has("base_ok") && !o.has("base_ok_precedente_du_jour") && o.getBoolean("essai"))
        assertEquals("Escalade", o.getJSONObject("consequence").getJSONObject("aujourdhui").getJSONArray("a_eviter").getJSONObject(0).getString("type"))
    }
}
