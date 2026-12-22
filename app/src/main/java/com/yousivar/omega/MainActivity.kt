package com.yousivar.omega

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel

private val Ink = Color(0xFF08090B)
private val Panel = Color(0xFF121417)
private val Silver = Color(0xFFD7D8DA)
private val Muted = Color(0xFF85888D)
private val Line = Color(0xFF272A2E)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { YousivarApp() }
    }
}

private enum class Destination { Home, Chat, History, Tools, Settings }

@Composable
private fun YousivarApp(viewModel: YousivarViewModel = viewModel()) {
    val context = LocalContext.current
    val preferences = remember { context.getSharedPreferences("yousivar_preferences", 0) }
    var page by remember { mutableStateOf(Destination.Home) }
    var dark by remember { mutableStateOf(preferences.getBoolean("dark", true)) }
    var arabic by remember { mutableStateOf(preferences.getBoolean("arabic", false)) }
    val state by viewModel.state.collectAsStateWithLifecycle()

    MaterialTheme(
        colorScheme = if (dark) darkColorScheme(
            primary = Silver, onPrimary = Ink, background = Ink, surface = Panel,
            onSurface = Silver, secondary = Color(0xFFB8BBC0), outline = Line,
        ) else lightColorScheme(
            primary = Ink, onPrimary = Silver, background = Color(0xFFF5F5F5),
            surface = Color.White, onSurface = Ink, secondary = Color(0xFF5E6268),
            outline = Color(0xFFD7D7D7),
        ),
    ) {
        CompositionLocalProvider(
            androidx.compose.ui.platform.LocalLayoutDirection provides
                if (arabic) LayoutDirection.Rtl else LayoutDirection.Ltr,
        ) {
            if (!state.authenticated) {
                AuthScreen(viewModel, arabic)
            } else {
                Scaffold(
                    containerColor = if (dark) Ink else Color(0xFFF5F5F5),
                    bottomBar = {
                        NavigationBar(containerColor = if (dark) Panel else Color.White) {
                            Destination.entries.forEach { item ->
                                NavigationBarItem(
                                    selected = page == item,
                                    onClick = { page = item },
                                    icon = {
                                        Icon(when (item) {
                                            Destination.Home -> Icons.Outlined.Home
                                            Destination.Chat -> Icons.Outlined.ChatBubbleOutline
                                            Destination.History -> Icons.Outlined.History
                                            Destination.Tools -> Icons.Outlined.AutoAwesome
                                            Destination.Settings -> Icons.Outlined.Settings
                                        }, null)
                                    },
                                    label = { Text(label(item, arabic), fontSize = 9.sp) },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = if (dark) Ink else Silver,
                                        indicatorColor = if (dark) Silver else Ink,
                                        selectedTextColor = if (dark) Silver else Ink,
                                        unselectedTextColor = Muted,
                                    ),
                                )
                            }
                        }
                    },
                ) { padding ->
                    Box(Modifier.fillMaxSize().padding(padding)) {
                        when (page) {
                            Destination.Home -> HomeScreen(arabic, { page = Destination.Chat }, { page = Destination.Tools })
                            Destination.Chat -> ChatScreen(viewModel, arabic)
                            Destination.History -> HistoryScreen(viewModel, arabic)
                            Destination.Tools -> ToolsScreen(viewModel, arabic)
                            Destination.Settings -> SettingsScreen(
                                dark = dark,
                                setDark = {
                                    dark = it
                                    preferences.edit().putBoolean("dark", it).apply()
                                },
                                arabic = arabic,
                                setArabic = {
                                    arabic = it
                                    preferences.edit().putBoolean("arabic", it).apply()
                                },
                                viewModel = viewModel,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AuthScreen(viewModel: YousivarViewModel, arabic: Boolean) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var register by remember { mutableStateOf(false) }
    var baseUrl by remember { mutableStateOf("http://10.0.2.2:8080/") }
    val state by viewModel.state.collectAsStateWithLifecycle()
    Column(
        Modifier.fillMaxSize().background(Ink).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text("Ω", color = Silver, fontSize = 56.sp, fontWeight = FontWeight.Bold)
        Text("YOUSIVAR–Ω", color = Silver, fontSize = 24.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.height(28.dp))
        OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Email") }, singleLine = true)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true)
        if (state.error != null) {
            Spacer(Modifier.height(8.dp))
            Text(state.error ?: "", color = Color(0xFFFFB4B4), fontSize = 12.sp)
        }
        Spacer(Modifier.height(14.dp))
        Button(
            onClick = {
                viewModel.setBaseUrl(baseUrl)
                if (register) viewModel.register(email, password) else viewModel.login(email, password)
            },
            enabled = !state.loading && email.isNotBlank() && password.length >= (if (register) 12 else 1),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(if (register) "Create account" else "Sign in")
        }
        TextButton(onClick = { register = !register }) {
            Text(if (register) "Already have an account" else "Create a new account")
        }
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            baseUrl,
            { baseUrl = it },
            Modifier.fillMaxWidth(),
            label = { Text("Backend URL") },
            singleLine = true,
        )
    }
}

@Composable
private fun BrandHeader() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(42.dp).background(Silver, RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) {
            Text("Ω", color = Ink, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        }
        Column {
            Text("YOUSIVAR–Ω", color = Silver, fontWeight = FontWeight.SemiBold, letterSpacing = 1.2.sp)
            Text("THE INTELLIGENT AI ECOSYSTEM", color = Muted, fontSize = 9.sp, letterSpacing = 1.5.sp)
        }
    }
}

@Composable
private fun HomeScreen(arabic: Boolean, onChat: () -> Unit, onTools: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 22.dp)) {
        item {
            Spacer(Modifier.height(20.dp)); BrandHeader(); Spacer(Modifier.height(34.dp))
            Text(if (arabic) "مرحباً بك" else "A new perspective", color = Silver, fontSize = 30.sp, fontWeight = FontWeight.Light)
            Text(if (arabic) "على الذكاء." else "on intelligence.", color = Silver, fontSize = 30.sp, fontWeight = FontWeight.Light)
            Spacer(Modifier.height(28.dp))
            Card(Modifier.fillMaxWidth().clickable(onClick = onChat), colors = CardDefaults.cardColors(containerColor = Silver), shape = RoundedCornerShape(18.dp)) {
                Row(Modifier.padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(if (arabic) "محادثة جديدة" else "Begin a conversation", color = Ink, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        Text(if (arabic) "اسأل، اكتب، استكشف" else "Ask, create, explore", color = Color.DarkGray, fontSize = 12.sp)
                    }
                    Icon(Icons.Outlined.ArrowForward, null, tint = Ink)
                }
            }
            Spacer(Modifier.height(24.dp))
            Text(if (arabic) "متجر الأدوات" else "TOOLS STORE", color = Muted, fontSize = 10.sp)
            Spacer(Modifier.height(8.dp))
            Card(Modifier.fillMaxWidth().clickable(onClick = onTools), colors = CardDefaults.cardColors(containerColor = Panel)) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("◈", color = Silver, fontSize = 22.sp)
                    Spacer(Modifier.width(12.dp))
                    Text(if (arabic) "الأدوات المتصلة بالقانون والتنفيذ" else "Configured tools and execution status", color = Silver)
                }
            }
        }
    }
}

@Composable
private fun ChatScreen(viewModel: YousivarViewModel, arabic: Boolean) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val clipboard = LocalClipboardManager.current
    var draft by remember { mutableStateOf("") }
    var editingId by remember { mutableStateOf<String?>(null) }
    var editingText by remember { mutableStateOf("") }
    LaunchedEffect(Unit) {
        if (state.currentConversation == null) viewModel.createConversation()
    }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        BrandHeader()
        Spacer(Modifier.height(16.dp))
        Text(state.currentConversation?.title ?: (if (arabic) "محادثة جديدة" else "New conversation"), color = Silver, fontSize = 21.sp)
        if (state.error != null) Text(state.error ?: "", color = Color(0xFFFFB4B4), fontSize = 12.sp)
        Spacer(Modifier.height(12.dp))
        LazyColumn(
            Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            val messages = state.currentConversation?.messages ?: emptyList()
            if (messages.isEmpty()) {
                item {
                    Box(Modifier.fillParentMaxSize(), contentAlignment = Alignment.Center) {
                        Text(if (arabic) "ابدأ بسؤال أو فكرة" else "Start with a question or an idea", color = Muted)
                    }
                }
            } else {
                items(messages) { message ->
                    Column(
                        Modifier.fillMaxWidth()
                            .background(if (message.role == "user") Color(0xFF25282C) else Panel, RoundedCornerShape(14.dp))
                            .padding(14.dp),
                    ) {
                        Text(if (message.role == "user") "YOU" else "Ω", color = Muted, fontSize = 9.sp)
                        Spacer(Modifier.height(4.dp))
                        if (editingId == message.id) {
                            OutlinedTextField(editingText, { editingText = it }, Modifier.fillMaxWidth())
                            Row {
                                TextButton(onClick = {
                                    viewModel.editMessage(message.id, editingText)
                                    editingId = null
                                }) { Text("Save") }
                                TextButton(onClick = { editingId = null }) { Text("Cancel") }
                            }
                        } else {
                            Text(message.content, color = Silver)
                        }
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            IconButton(onClick = { clipboard.setText(AnnotatedString(message.content)) }) {
                                Icon(Icons.Outlined.ContentCopy, null, tint = Muted)
                            }
                            if (message.role == "user") {
                                IconButton(onClick = { editingId = message.id; editingText = message.content }) {
                                    Icon(Icons.Outlined.Edit, null, tint = Muted)
                                }
                            }
                            if (message.role == "assistant") {
                                IconButton(onClick = { viewModel.regenerateMessage(message.id) }) {
                                    Icon(Icons.Outlined.Refresh, null, tint = Muted)
                                }
                            }
                            IconButton(onClick = { viewModel.deleteMessage(message.id) }) {
                                Icon(Icons.Outlined.Delete, null, tint = Muted)
                            }
                        }
                    }
                }
            }
            if (state.streamState == StreamState.Streaming || state.streamState == StreamState.Connecting) {
                item {
                    Text(
                        state.streamingText.ifEmpty { "Connecting…" },
                        Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(14.dp)).padding(14.dp),
                        color = Silver,
                    )
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(18.dp)).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            BasicTextField(
                value = draft,
                onValueChange = { draft = it },
                modifier = Modifier.weight(1f),
                textStyle = TextStyle(color = Silver, fontSize = 14.sp),
                decorationBox = { inner ->
                    if (draft.isEmpty()) Text(if (arabic) "اكتب رسالتك…" else "Write your message…", color = Muted)
                    inner()
                },
            )
            if (state.loading) {
                IconButton(onClick = { viewModel.stopStreaming() }) {
                    Icon(Icons.Outlined.StopCircle, null, tint = Silver)
                }
            } else {
                IconButton(
                    enabled = draft.trim().isNotEmpty() && state.currentConversation != null,
                    onClick = {
                        val content = draft.trim()
                        draft = ""
                        viewModel.sendMessage(content)
                    },
                ) { Icon(Icons.Outlined.ArrowUpward, null, tint = Silver) }
            }
        }
    }
}

@Composable
private fun HistoryScreen(viewModel: YousivarViewModel, arabic: Boolean) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    var search by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { viewModel.refreshConversations() }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        BrandHeader()
        Spacer(Modifier.height(18.dp))
        Text(if (arabic) "سجل المحادثات" else "Conversation history", color = Silver, fontSize = 21.sp)
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            search,
            {
                search = it
                viewModel.refreshConversations(it.ifBlank { null })
            },
            Modifier.fillMaxWidth(),
            placeholder = { Text("Search") },
            singleLine = true,
        )
        Spacer(Modifier.height(10.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(state.conversations) { conversation ->
                Card(
                    Modifier.fillFillWidth().clickable { viewModel.openConversation(conversation.id) },
                    colors = CardDefaults.cardColors(containerColor = Panel),
                ) {
                    Column(Modifier.padding(14.dp)) {
                        Text(conversation.title, color = Silver, fontWeight = FontWeight.Medium)
                        Text(conversation.updatedAt, color = Muted, fontSize = 10.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun ToolsScreen(viewModel: YousivarViewModel, arabic: Boolean) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { viewModel.refreshTools() }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        BrandHeader()
        Spacer(Modifier.height(22.dp))
        Text(if (arabic) "متجر الأدوات" else "YOUSIVAR TOOLS STORE", color = Silver, fontSize = 19.sp)
        Spacer(Modifier.height(12.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(state.tools) { tool ->
                Card(Modifier.fillFillWidth(), colors = CardDefaults.cardColors(containerColor = Panel)) {
                    Row(Modifier.padding(15.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tool.name, color = Silver)
                            Text(tool.category, color = Muted, fontSize = 9.sp)
                            Text(tool.description, color = Muted, fontSize = 11.sp)
                        }
                        Icon(Icons.Outlined.CheckCircle, null, tint = Silver)
                    }
                }
            }
        }
        Text(
            if (state.tools.isEmpty()) "No active tools returned by the backend." else "Tools are registered and server-executed.",
            color = Muted,
            fontSize = 10.sp,
            modifier = Modifier.padding(top = 8.dp),
        )
    }
}

@Composable
private fun SettingsScreen(
    dark: Boolean,
    setDark: (Boolean) -> Unit,
    arabic: Boolean,
    setArabic: (Boolean) -> Unit,
    viewModel: YousivarViewModel,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        BrandHeader()
        Spacer(Modifier.height(26.dp))
        Text(if (arabic) "الإعدادات" else "Settings", color = Silver, fontSize = 26.sp)
        Spacer(Modifier.height(18.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Dark appearance", color = Silver, modifier = Modifier.weight(1f))
            Switch(dark, setDark)
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Arabic / RTL", color = Silver, modifier = Modifier.weight(1f))
            Switch(arabic, setArabic)
        }
        Spacer(Modifier.height(18.dp))
        Text(state.currentUser?.email ?: "Signed in", color = Muted)
        Spacer(Modifier.height(18.dp))
        OutlinedButton(onClick = { viewModel.logout() }, modifier = Modifier.fillMaxWidth()) {
            Text("Sign out")
        }
    }
}

private fun Modifier.fillFillWidth(): Modifier = this.fillMaxWidth()

private fun label(destination: Destination, arabic: Boolean): String = when (destination) {
    Destination.Home -> if (arabic) "الرئيسية" else "Home"
    Destination.Chat -> if (arabic) "محادثة" else "Chat"
    Destination.History -> if (arabic) "السجل" else "History"
    Destination.Tools -> if (arabic) "الأدوات" else "Tools"
    Destination.Settings -> if (arabic) "الإعدادات" else "Settings"
}
