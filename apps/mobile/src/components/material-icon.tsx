import React, { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import * as Font from 'expo-font';
import glyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

const FONT_FAMILY = 'material-community';
const FONT_ASSET = require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialCommunityIcons.ttf');

export type MaterialIconName = keyof typeof glyphMap;

let fontReady = Font.isLoaded(FONT_FAMILY);
let fontLoad: Promise<void> | null = null;

function ensureMaterialCommunityFont(): Promise<void> {
  if (fontReady) return Promise.resolve();
  if (!fontLoad) {
    fontLoad = Font.loadAsync({ [FONT_FAMILY]: FONT_ASSET }).then(() => {
      fontReady = true;
    });
  }
  return fontLoad;
}

export function preloadMaterialCommunityFont(): Promise<void> {
  return ensureMaterialCommunityFont();
}

/** Functional icon — avoids @expo/vector-icons class Icon (Hermes: recentlyCreatedOwnerStacks crash). */
export function MaterialIcon({
  name,
  size = 24,
  color = '#0f172a',
  style,
}: {
  name: MaterialIconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  const [ready, setReady] = useState(fontReady);

  useEffect(() => {
    if (fontReady) {
      setReady(true);
      return;
    }
    void ensureMaterialCommunityFont().then(() => setReady(true));
  }, []);

  if (!ready) {
    return <Text style={[{ width: size, height: size }, style]} />;
  }

  const code = glyphMap[name];
  const glyph =
    typeof code === 'number' ? String.fromCodePoint(code) : typeof code === 'string' ? code : '?';

  return (
    <Text
      selectable={false}
      style={[
        {
          fontFamily: FONT_FAMILY,
          fontSize: size,
          color,
          lineHeight: size,
          textAlign: 'center',
        },
        style,
      ]}
    >
      {glyph}
    </Text>
  );
}
