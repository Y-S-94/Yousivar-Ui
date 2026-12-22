package com.yousivar.omega

import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

interface ApiService {
    @POST("/api/v1/auth/register")
    suspend fun register(@Body request: AuthRequest): AuthResponse

    @POST("/api/v1/auth/login")
    suspend fun login(@Body request: AuthRequest): AuthResponse

    @POST("/api/v1/auth/logout")
    suspend fun logout(@Header("Authorization") authorization: String)

    @GET("/api/v1/auth/me")
    suspend fun me(@Header("Authorization") authorization: String): UserDto

    @POST("/api/v1/conversations")
    suspend fun createConversation(@Header("Authorization") authorization: String, @Body request: ConversationCreateRequest): ConversationDto

    @GET("/api/v1/conversations")
    suspend fun listConversations(
        @Header("Authorization") authorization: String,
        @Query("search") search: String? = null,
        @Query("limit") limit: Int = 30,
    ): ConversationListDto

    @GET("/api/v1/conversations/{conversationId}")
    suspend fun conversation(
        @Header("Authorization") authorization: String,
        @Path("conversationId") conversationId: String,
    ): ConversationDetailDto

    @PATCH("/api/v1/conversations/{conversationId}")
    suspend fun updateConversation(
        @Header("Authorization") authorization: String,
        @Path("conversationId") conversationId: String,
        @Body request: ConversationUpdateRequest,
    ): ConversationDto

    @DELETE("/api/v1/conversations/{conversationId}")
    suspend fun deleteConversation(
        @Header("Authorization") authorization: String,
        @Path("conversationId") conversationId: String,
    )

    @POST("/api/v1/conversations/{conversationId}/messages")
    suspend fun sendMessage(
        @Header("Authorization") authorization: String,
        @Path("conversationId") conversationId: String,
        @Body request: SendMessageRequest,
    ): SendMessageResponse

    @GET("/api/v1/tools")
    suspend fun listTools(@Header("Authorization") authorization: String): ToolListDto
}
