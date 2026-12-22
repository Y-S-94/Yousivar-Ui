package com.yousivar.omega

import org.json.JSONObject

data class SseEvent(val type: String, val content: String = "", val error: String? = null)

object SseParser {
    fun parseLine(line: String): SseEvent? {
        if (!line.startsWith("data:")) return null
        val data = line.removePrefix("data:").trim()
        if (data.isEmpty()) return null
        return try {
            val json = JSONObject(data)
            val type = json.optString("type")
            SseEvent(
                type = type,
                content = json.optString("content"),
                error = json.optString("error").ifEmpty { null },
            )
        } catch (_: Throwable) {
            null
        }
    }
}
