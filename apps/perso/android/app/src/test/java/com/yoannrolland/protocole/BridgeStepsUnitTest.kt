package com.yoannrolland.protocole

import com.yoannrolland.protocole.bridge.BridgeSteps
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pont JEFFREY (28/11/2026) : quelles questions relisent les pas du jour, et le délai laissé à la page. */
class BridgeStepsUnitTest {
    private val today = "2026-11-28"
    private fun lire(json: String) = BridgeSteps.wanted("lire", json, today)

    @Test fun lesSujetsQuiPortentLesPasDuJourRelisent() {
        for (s in listOf("forme", "brief", "point", "bilan")) assertTrue(s, lire("{\"sujet\":\"$s\"}"))
        assertTrue(BridgeSteps.wanted("analyse", "{\"type\":\"point\"}", today))
    }

    @Test fun agirEtLesAutresOperationsNeSontPasRalenties() {
        assertFalse(BridgeSteps.wanted("agir", "{\"action\":\"eau\"}", today))
        assertFalse(BridgeSteps.wanted("version", "{}", today))
        assertFalse(BridgeSteps.wanted("brief_fait", "{}", today))
        assertFalse(lire("{\"sujet\":\"seance\"}"))
        assertFalse(lire("{\"sujet\":\"macros\"}"))
        assertFalse(lire("{\"sujet\":\"sport_du_jour\"}"))
        assertFalse(lire("pas du json"))
    }

    @Test fun jourAujourdhuiOuSansDateRelitUnJourPasseNon() {
        assertTrue(lire("{\"sujet\":\"jour\"}"))
        assertTrue(lire("{\"sujet\":\"jour\",\"date\":null}"))
        assertTrue(lire("{\"sujet\":\"jour\",\"date\":\"\"}"))
        assertTrue(lire("{\"sujet\":\"jour\",\"date\":\"2026-11-28\"}"))
        assertFalse(lire("{\"sujet\":\"jour\",\"date\":\"2026-11-27\"}"))
        assertFalse(lire("{\"sujet\":\"jour\",\"date\":\"2026-11-29\"}"))
    }

    @Test fun periodeRelitSeulementSiElleContientAujourdhui() {
        assertTrue(lire("{\"sujet\":\"periode\",\"du\":\"2026-11-22\",\"au\":\"2026-11-28\"}"))
        assertTrue(lire("{\"sujet\":\"periode\",\"du\":\"2026-11-28\",\"au\":\"2026-12-02\"}"))
        assertFalse(lire("{\"sujet\":\"periode\",\"du\":\"2026-11-01\",\"au\":\"2026-11-27\"}"))
        assertFalse(lire("{\"sujet\":\"periode\",\"du\":\"2026-11-29\",\"au\":\"2026-12-05\"}"))
        assertFalse(lire("{\"sujet\":\"periode\"}"))
    }

    @Test fun laRelectureEstPriseSurLeDelaiDeLaLectureJamaisEnPlus() {
        assertEquals(17_500L, BridgeSteps.pageTimeout(20_000L, 2_500L))
        assertEquals(20_000L, BridgeSteps.pageTimeout(20_000L, 0L))
        assertEquals(20_000L, BridgeSteps.pageTimeout(20_000L, -5L))
        assertEquals(0L, BridgeSteps.pageTimeout(20_000L, 25_000L))
    }
}
