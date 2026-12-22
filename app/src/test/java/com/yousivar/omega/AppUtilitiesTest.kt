package com.yousivar.omega

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AppUtilitiesTest {
    @Test
    fun normalizeBaseUrlAddsHttpsAndTrailingSlash() {
        assertEquals("https://api.example.test/", AppUtilities.normalizeBaseUrl("api.example.test"))
    }

    @Test
    fun normalizeBaseUrlPreservesLocalHttpDevelopmentUrl() {
        assertEquals("http://10.0.2.2:8080/", AppUtilities.normalizeBaseUrl("http://10.0.2.2:8080"))
    }

    @Test
    fun bearerTokenRejectsBlankTokens() {
        assertNull(AppUtilities.bearerToken(" "))
        assertEquals("Bearer abc", AppUtilities.bearerToken("abc"))
    }
}
