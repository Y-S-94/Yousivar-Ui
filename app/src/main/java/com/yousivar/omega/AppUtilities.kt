package com.yousivar.omega

object AppUtilities {
    fun normalizeBaseUrl(value: String): String {
        val trimmed = value.trim()
        val fallback = "http://10.0.2.2:8080/"
        if (trimmed.isEmpty()) return fallback
        val withScheme = if (trimmed.contains("://")) trimmed else "https://$trimmed"
        return if (withScheme.endsWith("/")) withScheme else "$withScheme/"
    }

    fun bearerToken(token: String?): String? =
        token?.takeIf { it.isNotBlank() }?.let { "Bearer $it" }
}
