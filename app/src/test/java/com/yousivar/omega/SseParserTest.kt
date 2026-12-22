package com.yousivar.omega

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SseParserTest {
    @Test
    fun parsesDeltaEvent() {
        val event = SseParser.parseLine("""data: {"type":"delta","content":"Hello"}""")
        assertEquals("delta", event?.type)
        assertEquals("Hello", event?.content)
    }

    @Test
    fun parsesDoneAndErrorEvents() {
        assertEquals("done", SseParser.parseLine("""data: {"type":"done"}""")?.type)
        assertEquals("provider_unavailable", SseParser.parseLine(
            """data: {"type":"error","error":"provider_unavailable"}""",
        )?.error)
    }

    @Test
    fun ignoresNonDataAndMalformedLines() {
        assertNull(SseParser.parseLine("event: message"))
        assertNull(SseParser.parseLine("data: not-json"))
    }
}
