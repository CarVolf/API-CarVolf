package com.carvolf.garage.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/*
 * CarVolf identity from docs/design/design-system.md: #1C70D4 blue for the primary action and the
 * current selection only, quiet neutral surfaces, 16px cards, 1px hairlines instead of shadows.
 */
private val Blue = Color(0xFF1C70D4)
private val BlueDark = Color(0xFF5B9BE6)

private val Light = lightColorScheme(
    primary = Blue,
    onPrimary = Color.White,
    background = Color(0xFFFAFAFA),
    surface = Color.White,
    surfaceVariant = Color(0xFFF4F4F5),
    onSurface = Color(0xFF18181B),
    onSurfaceVariant = Color(0xFF52525B),
    outline = Color(0xFFE4E4E7),
    outlineVariant = Color(0xFFE4E4E7),
    error = Color(0xFFDC2626),
)

private val Dark = darkColorScheme(
    primary = BlueDark,
    onPrimary = Color(0xFF0B0B0C),
    background = Color(0xFF0B0B0C),
    surface = Color(0xFF18181B),
    surfaceVariant = Color(0xFF27272A),
    onSurface = Color(0xFFF4F4F5),
    onSurfaceVariant = Color(0xFFA1A1AA),
    outline = Color(0xFF3F3F46),
    outlineVariant = Color(0xFF3F3F46),
    error = Color(0xFFF87171),
)

private val CarVolfShapes = Shapes(
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp),
)

@Composable
fun CarVolfTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (dark) Dark else Light, shapes = CarVolfShapes, content = content)
}
