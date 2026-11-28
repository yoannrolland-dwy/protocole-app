package com.yoannrolland.protocole

import com.yoannrolland.protocole.bridge.BridgeOps
import com.yoannrolland.protocole.bridge.BridgeSteps
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pont JEFFREY (28/11/2026) : opérations acceptées et délai de chacune (contexte du coach, carnet). */
class BridgeOpsUnitTest {
    @Test fun lesNouvellesOperationsSontAcceptees() {
        for (op in listOf("version", "lire", "analyse", "brief_fait", "agir", "contexte_vu", "verser")) assertTrue(op, op in BridgeOps.OPS)
        assertFalse("inventee" in BridgeOps.OPS)
    }

    @Test fun unAppelALiaA90SecondesLeReste20() {
        assertEquals(90_000L, BridgeOps.limitMs("analyse"))
        assertEquals(90_000L, BridgeOps.limitMs("verser"))
        for (op in listOf("version", "lire", "brief_fait", "agir", "contexte_vu")) assertEquals(op, 20_000L, BridgeOps.limitMs(op))
    }

    @Test fun leVersementEtLeNonNeRelisentPasLesPas() {
        assertFalse(BridgeSteps.wanted("verser", "{\"date\":\"2026-11-27\",\"echanges\":\"…\"}", "2026-11-28"))
        assertFalse(BridgeSteps.wanted("contexte_vu", "{\"empreinte\":\"abc\"}", "2026-11-28"))
        assertFalse(BridgeSteps.wanted("lire", "{\"sujet\":\"contexte\"}", "2026-11-28"))
        assertFalse(BridgeSteps.wanted("lire", "{\"sujet\":\"carnet\"}", "2026-11-28"))
    }
}
