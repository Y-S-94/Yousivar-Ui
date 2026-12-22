package com.yousivar.omega

import com.squareup.moshi.Json

data class UserDto(val id: String, val email: String)

data class AuthRequest(val email: String, val password: String)

data class AuthResponse(
    val tokenType: String,
    val accessToken: String,
    val expiresAt: String,
    val user: UserDto,
)

data class ConversationCreateRequest(
    val title: String? = null,
    val model: String? = null,
    val systemPrompt: String? = null,
)

data class ConversationUpdateRequest(
    val title: String? = null,
    val model: String? = null,
    val systemPrompt: String? = null,
)

data class ConversationDto(
    val id: String,
    val title: String,
    val model: String?,
    val systemPrompt: String?,
    val createdAt: String,
    val updatedAt: String,
)

data class ConversationListDto(val conversations: List<ConversationDto>)

data class MessageUsageDto(
    val promptTokens: Int?,
    val completionTokens: Int?,
    val totalTokens: Int?,
)

data class MessageDto(
    val id: String,
    val role: String,
    val content: String,
    val model: String?,
    val usage: MessageUsageDto?,
    val createdAt: String,
    val editedAt: String? = null,
)

data class ConversationDetailDto(
    val id: String,
    val title: String,
    val model: String?,
    val systemPrompt: String?,
    val createdAt: String,
    val updatedAt: String,
    val messages: List<MessageDto>,
)

data class SendMessageRequest(val content: String, val model: String? = null)

data class SendMessageResponse(
    val conversationId: String,
    val userMessage: MessageDto,
    val assistantMessage: MessageDto,
)

data class ApiErrorDto(val error: String)

data class ToolDto(
    val id: String,
    val name: String,
    val description: String,
    val category: String,
    val version: String,
    val timeoutMs: Int,
    val enabled: Boolean,
)

data class ToolListDto(val tools: List<ToolDto>)
