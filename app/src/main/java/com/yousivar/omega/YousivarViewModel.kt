package com.yousivar.omega

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import retrofit2.HttpException
import kotlinx.coroutines.Job
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

data class AppUiState(
    val authenticated: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null,
    val currentUser: UserDto? = null,
    val conversations: List<ConversationDto> = emptyList(),
    val currentConversation: ConversationDetailDto? = null,
    val tools: List<ToolDto> = emptyList(),
    val streamState: StreamState = StreamState.Idle,
    val streamingText: String = "",
)

enum class StreamState { Idle, Connecting, Streaming, Completed, Failed, Cancelled }

class YousivarViewModel(application: Application) : AndroidViewModel(application) {
    private val storage = SessionStorage(application)
    private val _state = MutableStateFlow(AppUiState(authenticated = storage.getToken()?.isNotBlank() == true))
    val state: StateFlow<AppUiState> = _state.asStateFlow()
    private var streamJob: Job? = null

    init {
        if (_state.value.authenticated) refreshSession()
    }

    private fun service() = ApiClient.service(storage.getBaseUrl())
    private fun bearer() = "Bearer ${storage.getToken().orEmpty()}"

    private fun friendlyError(error: Throwable): String = when (error) {
        is HttpException -> when (error.code()) {
            401 -> "Session is missing or expired."
            429 -> "Too many attempts. Please wait."
            503 -> "The AI provider or backend is unavailable."
            else -> "Request failed (${error.code()})."
        }
        else -> error.message ?: "Network connection failed."
    }

    fun setBaseUrl(baseUrl: String) {
        storage.setBaseUrl(baseUrl)
        if (storage.getToken().isNullOrBlank()) _state.value = _state.value.copy(error = null)
    }

    fun register(email: String, password: String) = authenticate(email, password, register = true)
    fun login(email: String, password: String) = authenticate(email, password, register = false)

    private fun authenticate(email: String, password: String, register: Boolean) {
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            try {
                val auth = if (register) service().register(AuthRequest(email.trim(), password))
                else service().login(AuthRequest(email.trim(), password))
                storage.saveSession(auth)
                _state.value = _state.value.copy(authenticated = true, loading = false, currentUser = auth.user)
                refreshConversations()
            } catch (error: Throwable) {
                _state.value = _state.value.copy(loading = false, error = friendlyError(error))
            }
        }
    }

    fun refreshSession() {
        viewModelScope.launch {
            val token = storage.getToken()
            if (token.isNullOrBlank()) {
                storage.clearSession()
                _state.value = AppUiState(authenticated = false)
                return@launch
            }
            try {
                val user = service().me(bearer())
                _state.value = _state.value.copy(authenticated = true, currentUser = user, loading = false)
                refreshConversations()
            } catch (error: Throwable) {
                if (error is HttpException && error.code() == 401) storage.clearSession()
                _state.value = _state.value.copy(
                    authenticated = false,
                    loading = false,
                    error = if (error is HttpException && error.code() == 401) "Your session expired." else friendlyError(error),
                )
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            try {
                if (!storage.getToken().isNullOrBlank()) service().logout(bearer())
            } catch (_: Throwable) {
            }
            storage.clearSession()
            _state.value = AppUiState(authenticated = false)
        }
    }

    fun refreshConversations(search: String? = null) {
        viewModelScope.launch {
            try {
                val result = service().listConversations(bearer(), search)
                _state.value = _state.value.copy(conversations = result.conversations, error = null)
            } catch (error: Throwable) {
                _state.value = _state.value.copy(error = friendlyError(error))
            }
        }

    }

    fun refreshTools() {
        viewModelScope.launch {
            try {
                val result = service().listTools(bearer())
                _state.value = _state.value.copy(tools = result.tools, error = null)
            } catch (error: Throwable) {
                _state.value = _state.value.copy(error = friendlyError(error))
            }
        }
    }

    fun openConversation(conversationId: String) {
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            try {
                val detail = service().conversation(bearer(), conversationId)
                _state.value = _state.value.copy(currentConversation = detail, loading = false)
            } catch (error: Throwable) {
                _state.value = _state.value.copy(loading = false, error = friendlyError(error))
            }
        }
    }

    fun createConversation() {
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            try {
                val conversation = service().createConversation(bearer(), ConversationCreateRequest())
                refreshConversations()
                openConversation(conversation.id)
            } catch (error: Throwable) {
                _state.value = _state.value.copy(loading = false, error = friendlyError(error))
            }
        }
    }

    fun sendMessage(content: String) {
        val conversationId = _state.value.currentConversation?.id ?: return
        streamJob?.cancel()
        streamJob = viewModelScope.launch(Dispatchers.IO) {
            val baseUrl = storage.getBaseUrl()
            val url = baseUrl.ensureTrailingSlashForUrl() + "api/v1/conversations/$conversationId/messages/stream"
            val body = """{"content":${org.json.JSONObject.quote(content.trim())},"model":null}"""
                .toRequestBody("application/json".toMediaType())
            val request = Request.Builder()
                .url(url)
                .header("Authorization", bearer())
                .header("Accept", "text/event-stream")
                .post(body)
                .build()
            val client = ApiClient.rawClient()
            withContext(Dispatchers.Main) {
                _state.value = _state.value.copy(
                    loading = true,
                    error = null,
                    streamState = StreamState.Connecting,
                    streamingText = "",
                )
            }
            try {
                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) throw HttpException(
                        retrofit2.Response.error<Any>(response.body ?: okhttp3.ResponseBody.create(
                            "application/json".toMediaType(),
                            """{"error":"provider_error"}""",
                        ), response),
                    )
                    val source = response.body?.source() ?: throw java.io.IOException("Empty SSE response")
                    var completed = false
                    while (!source.exhausted()) {
                        val line = source.readUtf8Line() ?: break
                        val event = SseParser.parseLine(line)
                        if (event != null) {
                            when (event.type) {
                                "delta" -> {
                                    val detail = _state.value.currentConversation
                                    val partial = _state.value.streamingText + event.content
                                    withContext(Dispatchers.Main) {
                                        _state.value = _state.value.copy(
                                            streamState = StreamState.Streaming,
                                            streamingText = partial,
                                            loading = true,
                                        )
                                    }
                                }
                                "done" -> {
                                    completed = true
                                    val detail = service().conversation(bearer(), conversationId)
                                    withContext(Dispatchers.Main) {
                                        _state.value = _state.value.copy(
                                            currentConversation = detail,
                                            loading = false,
                                            streamState = StreamState.Completed,
                                            streamingText = "",
                                        )
                                        refreshConversations()
                                    }
                                }
                                "error" -> throw java.io.IOException(event.error ?: "Streaming provider error")
                            }
                        }
                    }
                    if (!completed) throw java.io.IOException("SSE connection interrupted")
                }
            } catch (error: Throwable) {
                val cancelled = streamJob?.isCancelled == true || error is kotlinx.coroutines.CancellationException
                val partial = _state.value.streamingText
                if (partial.isNotEmpty()) {
                    try {
                        val detail = service().conversation(bearer(), conversationId)
                        withContext(Dispatchers.Main) {
                            _state.value = _state.value.copy(
                                currentConversation = detail,
                                loading = false,
                                streamState = if (cancelled) StreamState.Cancelled else StreamState.Failed,
                                streamingText = partial,
                                error = if (cancelled) null else "Stream interrupted. Partial response preserved.",
                            )
                        }
                    } catch (_: Throwable) {
                        withContext(Dispatchers.Main) {
                            _state.value = _state.value.copy(
                                loading = false,
                                streamState = if (cancelled) StreamState.Cancelled else StreamState.Failed,
                                streamingText = partial,
                                error = if (cancelled) null else "Stream interrupted.",
                            )
                        }
                    }
                } else {
                    withContext(Dispatchers.Main) {
                        _state.value = _state.value.copy(
                            loading = false,
                            streamState = if (cancelled) StreamState.Cancelled else StreamState.Failed,
                            error = if (cancelled) null else friendlyError(error),
                        )
                    }
                }
            }
        }
    }

    fun stopStreaming() {
        streamJob?.cancel()
        streamJob = null
        _state.value = _state.value.copy(
            loading = false,
            streamState = StreamState.Cancelled,
        )
    }

    private fun String.ensureTrailingSlashForUrl(): String =
        if (endsWith("/")) this else "$this/"

    fun renameConversation(title: String) {
        val conversationId = _state.value.currentConversation?.id ?: return
        viewModelScope.launch {
            try {
                val updated = service().updateConversation(bearer(), conversationId, ConversationUpdateRequest(title = title.trim()))
                val detail = _state.value.currentConversation?.copy(title = updated.title)
                _state.value = _state.value.copy(currentConversation = detail)
                refreshConversations()
            } catch (error: Throwable) {
                _state.value = _state.value.copy(error = friendlyError(error))
            }
        }
    }

    fun deleteConversation(conversationId: String) {
        viewModelScope.launch {
            try {
                service().deleteConversation(bearer(), conversationId)
                if (_state.value.currentConversation?.id == conversationId) _state.value = _state.value.copy(currentConversation = null)
                refreshConversations()
            } catch (error: Throwable) {
                _state.value = _state.value.copy(error = friendlyError(error))
            }
        }

        fun editMessage(messageId: String, content: String) {
            val conversationId = _state.value.currentConversation?.id ?: return
            viewModelScope.launch {
                try {
                    service().editMessage(bearer(), conversationId, messageId, SendMessageRequest(content.trim()))
                    openConversation(conversationId)
                } catch (error: Throwable) {
                    _state.value = _state.value.copy(error = friendlyError(error))
                }
            }
        }

        fun deleteMessage(messageId: String) {
            val conversationId = _state.value.currentConversation?.id ?: return
            viewModelScope.launch {
                try {
                    service().deleteMessage(bearer(), conversationId, messageId)
                    openConversation(conversationId)
                } catch (error: Throwable) {
                    _state.value = _state.value.copy(error = friendlyError(error))
                }
            }
        }

        fun regenerateMessage(messageId: String) {
            val conversationId = _state.value.currentConversation?.id ?: return
            viewModelScope.launch {
                _state.value = _state.value.copy(loading = true, error = null)
                try {
                    service().regenerateMessage(bearer(), conversationId, messageId)
                    openConversation(conversationId)
                } catch (error: Throwable) {
                    _state.value = _state.value.copy(loading = false, error = friendlyError(error))
                }
            }
        }
    }
}
