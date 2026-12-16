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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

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

private enum class Destination { Home, Chat, Tools, Settings }
private data class Message(val text: String, val fromUser: Boolean)

@Composable private fun YousivarApp() {
    var page by remember { mutableStateOf(Destination.Home) }
    var dark by remember { mutableStateOf(true) }
    var arabic by remember { mutableStateOf(false) }
    val messages = remember { mutableStateListOf<Message>() }
    MaterialTheme(colorScheme = darkColorScheme(primary = Silver, onPrimary = Ink, background = Ink, surface = Panel, onSurface = Silver, secondary = Color(0xFFB8BBC0), outline = Line)) {
        CompositionLocalProvider(androidx.compose.ui.platform.LocalLayoutDirection provides if (arabic) androidx.compose.ui.unit.LayoutDirection.Rtl else androidx.compose.ui.unit.LayoutDirection.Ltr) {
            Scaffold(containerColor = Ink, bottomBar = {
                NavigationBar(containerColor = Panel) {
                    Destination.entries.forEach { item ->
                        NavigationBarItem(selected = page == item, onClick = { page = item },
                            icon = { Icon(when (item) { Destination.Home -> Icons.Outlined.Home; Destination.Chat -> Icons.Outlined.ChatBubbleOutline; Destination.Tools -> Icons.Outlined.AutoAwesome; Destination.Settings -> Icons.Outlined.Settings }, null) },
                            label = { Text(label(item, arabic), fontSize = 10.sp) }, colors = NavigationBarItemDefaults.colors(selectedIconColor = Ink, indicatorColor = Silver, selectedTextColor = Silver, unselectedTextColor = Muted))
                    }
                }
            }) { pad ->
                Box(Modifier.fillMaxSize().background(Ink).padding(pad)) {
                    when (page) {
                        Destination.Home -> HomeScreen(arabic, onChat = { page = Destination.Chat }, onTools = { page = Destination.Tools })
                        Destination.Chat -> ChatScreen(messages, arabic)
                        Destination.Tools -> ToolsScreen(arabic)
                        Destination.Settings -> SettingsScreen(dark, { dark = it }, arabic, { arabic = it })
                    }
                }
            }
        }
    }
}

@Composable private fun BrandHeader() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(42.dp).background(Silver, RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) { Text("Ω", color = Ink, fontSize = 26.sp, fontWeight = FontWeight.Bold) }
        Column { Text("YOUSIVAR–Ω", color = Silver, fontWeight = FontWeight.SemiBold, letterSpacing = 1.2.sp); Text("THE INTELLIGENT AI ECOSYSTEM", color = Muted, fontSize = 9.sp, letterSpacing = 1.5.sp) }
    }
}

@Composable private fun HomeScreen(ar: Boolean, onChat: () -> Unit, onTools: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 22.dp)) {
        Spacer(Modifier.height(20.dp)); BrandHeader(); Spacer(Modifier.height(34.dp))
        Text(if (ar) "مرحباً بك" else "A new perspective", color = Silver, fontSize = 30.sp, fontWeight = FontWeight.Light)
        Text(if (ar) "على الذكاء." else "on intelligence.", color = Silver, fontSize = 30.sp, fontWeight = FontWeight.Light)
        Spacer(Modifier.height(10.dp)); Text(if (ar) "مساحة واحدة لأفكارك وأدواتك الذكية." else "One considered space for your ideas and intelligent tools.", color = Muted, fontSize = 14.sp)
        Spacer(Modifier.height(28.dp))
        Card(Modifier.fillMaxWidth().clickable(onClick = onChat), colors = CardDefaults.cardColors(containerColor = Silver), shape = RoundedCornerShape(18.dp)) {
            Row(Modifier.padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(if(ar) "محادثة جديدة" else "Begin a conversation", color = Ink, fontSize = 17.sp, fontWeight = FontWeight.SemiBold); Spacer(Modifier.height(5.dp)); Text(if(ar) "اسأل، اكتب، استكشف" else "Ask, create, explore", color = Color.DarkGray, fontSize = 12.sp) }
                Icon(Icons.Outlined.ArrowForward, null, tint = Ink)
            }
        }
        Spacer(Modifier.height(30.dp)); SectionTitle(if(ar) "استكشف المنظومة" else "Explore the ecosystem")
        Spacer(Modifier.height(12.dp)); Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            FeatureCard("✦", if(ar) "مساعد ذكي" else "AI assistant", if(ar) "حواراتك وأفكارك" else "Your ideas, in dialogue", Modifier.weight(1f), onChat)
            FeatureCard("◈", if(ar) "متجر الأدوات" else "Tools store", if(ar) "أدوات لكل مهمة" else "Purpose-built tools", Modifier.weight(1f), onTools)
        }
        Spacer(Modifier.height(28.dp)); SectionTitle(if(ar) "مصممة لتنجز" else "Designed to help you")
        Spacer(Modifier.height(12.dp))
        listOf("✎" to (if(ar) "كتابة وصياغة" else "Writing & expression"), "⌘" to (if(ar) "برمجة وبحث" else "Code & research"), "◇" to (if(ar) "مستندات ومعرفة" else "Documents & knowledge")).forEach { (icon, title) ->
            Row(Modifier.fillMaxWidth().padding(vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) { Text(icon, color = Silver, fontSize = 19.sp, modifier = Modifier.width(42.dp)); Text(title, color = Silver, fontSize = 14.sp); Spacer(Modifier.weight(1f)); Icon(Icons.Outlined.ChevronRight, null, tint = Muted) }
        }
    }
}

@Composable private fun SectionTitle(text: String) { Text(text.uppercase(), color = Muted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.4.sp) }
@Composable private fun FeatureCard(icon: String, title: String, sub: String, modifier: Modifier, click: () -> Unit) {
    Card(modifier.clickable(onClick = click), colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(16.dp)) {
        Column(Modifier.padding(16.dp)) { Text(icon, color = Silver, fontSize = 22.sp); Spacer(Modifier.height(24.dp)); Text(title, color = Silver, fontSize = 14.sp, fontWeight = FontWeight.Medium); Spacer(Modifier.height(4.dp)); Text(sub, color = Muted, fontSize = 10.sp) }
    }
}

@Composable private fun ChatScreen(messages: MutableList<Message>, ar: Boolean) {
    var draft by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        BrandHeader(); Spacer(Modifier.height(18.dp)); Text(if(ar) "محادثة جديدة" else "New conversation", color = Silver, fontSize = 21.sp)
        Text(if(ar) "الموفر: غير متصل" else "Provider: not configured", color = Muted, fontSize = 11.sp); Spacer(Modifier.height(18.dp))
        if (messages.isEmpty()) Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { Column(horizontalAlignment = Alignment.CenterHorizontally) { Text("Ω", color = Silver, fontSize = 44.sp); Text(if(ar) "ابدأ بسؤال أو فكرة" else "Start with a question or an idea", color = Muted, fontSize = 14.sp) } }
        else LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) { items(messages) { m -> Text(m.text, Modifier.fillMaxWidth().background(if(m.fromUser) Color(0xFF25282C) else Panel, RoundedCornerShape(14.dp)).padding(14.dp), color = Silver) } }
        Row(Modifier.fillMaxWidth().background(Panel, RoundedCornerShape(18.dp)).padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
            BasicTextField(value = draft, onValueChange = { draft = it }, modifier = Modifier.weight(1f), textStyle = androidx.compose.ui.text.TextStyle(color = Silver, fontSize = 14.sp), decorationBox = { inner -> Box { if(draft.isEmpty()) Text(if(ar) "اكتب رسالتك…" else "Write your message…", color = Muted); inner() } })
            IconButton(onClick = { if(draft.isNotBlank()) { messages.add(Message(draft.trim(), true)); draft = "" } }) { Icon(Icons.Outlined.ArrowUpward, null, tint = Silver) }
        }
        Text(if(ar) "اربط موفر ذكاء اصطناعي من الإعدادات لتفعيل الإجابات." else "Connect an AI provider in settings to enable responses.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 8.dp))
    }
}

private data class Tool(val name: String, val category: String, val description: String)
@Composable private fun ToolsScreen(ar: Boolean) {
    var query by remember { mutableStateOf("") }
    val tools = listOf(Tool("AI Writer","Writing","Draft and refine original text"), Tool("Text Summarizer","Writing","Condense long text into key points"), Tool("Translator","Writing","Translate text between languages"), Tool("Code Generator","Programming","Generate code from a clear request"), Tool("Code Explainer","Programming","Understand code and its behavior"), Tool("Email Writer","Productivity","Compose a polished email"), Tool("Document Analyzer","Documents","Ask structured questions about text"), Tool("Research Assistant","Research","Organize a research brief"))
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        BrandHeader(); Spacer(Modifier.height(22.dp)); Text("YOUSIVAR TOOLS STORE", color = Silver, fontSize = 19.sp, fontWeight = FontWeight.Medium, letterSpacing = 1.sp)
        Spacer(Modifier.height(14.dp)); OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), placeholder = { Text("Search tools") }, leadingIcon = { Icon(Icons.Outlined.Search, null) }, singleLine = true, shape = RoundedCornerShape(14.dp))
        Spacer(Modifier.height(14.dp)); LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(tools.filter { it.name.contains(query, true) || it.category.contains(query, true) }) { tool ->
                Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(14.dp)) {
                    Row(Modifier.fillMaxWidth().padding(15.dp), verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(tool.name, color = Silver, fontWeight = FontWeight.Medium); Text(tool.category.uppercase(), color = Muted, fontSize = 9.sp, letterSpacing = 1.sp); Text(tool.description, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp)) }; Icon(Icons.Outlined.Lock, null, tint = Muted, modifier = Modifier.size(16.dp)) }
                }
            }
        }
        Text(if(ar) "تحتاج الأدوات إلى موفر ذكاء متصل." else "Tool execution requires a connected AI provider.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable private fun SettingsScreen(dark: Boolean, setDark: (Boolean) -> Unit, ar: Boolean, setAr: (Boolean) -> Unit) {
    Column(Modifier.fillMaxSize().padding(20.dp)) {
        BrandHeader(); Spacer(Modifier.height(26.dp)); Text(if(ar) "الإعدادات" else "Settings", color = Silver, fontSize = 26.sp); Spacer(Modifier.height(18.dp))
        SettingRow(if(ar) "المظهر الداكن" else "Dark appearance", if(ar) "واجهة سوداء وفضية" else "Black and silver interface") { Switch(dark, setDark) }
        SettingRow(if(ar) "اللغة العربية" else "Arabic language", if(ar) "تخطيط من اليمين إلى اليسار" else "Right-to-left interface") { Switch(ar, setAr) }
        Spacer(Modifier.height(18.dp)); Text(if(ar) "الذكاء الاصطناعي" else "AI CONNECTION", color = Muted, fontSize = 10.sp, letterSpacing = 1.4.sp); Spacer(Modifier.height(8.dp))
        Card(colors = CardDefaults.cardColors(containerColor = Panel)) { Column(Modifier.padding(16.dp)) { Text(if(ar) "لا يوجد موفر متصل" else "No provider connected", color = Silver, fontWeight = FontWeight.Medium); Spacer(Modifier.height(5.dp)); Text(if(ar) "يتم حفظ مفاتيح الإنتاج على الخادم فقط." else "Production credentials belong on your backend. This starter keeps no provider secrets in the APK.", color = Muted, fontSize = 12.sp) } }
        Spacer(Modifier.height(22.dp)); Text("YOUSIVAR–Ω · 0.1.0", color = Muted, fontSize = 12.sp)
    }
}

@Composable private fun SettingRow(title: String, subtitle: String, trailing: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) { Column(Modifier.weight(1f)) { Text(title, color = Silver, fontSize = 14.sp); Text(subtitle, color = Muted, fontSize = 11.sp) }; trailing() }
}
private fun label(destination: Destination, ar: Boolean): String = when(destination) {
    Destination.Home -> if(ar) "الرئيسية" else "Home"
    Destination.Chat -> if(ar) "محادثة" else "Chat"
    Destination.Tools -> if(ar) "الأدوات" else "Tools"
    Destination.Settings -> if(ar) "الإعدادات" else "Settings"
}
