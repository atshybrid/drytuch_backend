import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';

/** Types out text (strips **bold** markers while typing, then shows bold). */
export function TypedText({ text, speed = 24, onDone, style }: { text: string; speed?: number; onDone?: () => void; style?: any }) {
  const plain = text.replace(/\*\*/g, '');
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const t = setInterval(() => setN((x) => { if (x + 2 >= plain.length) { clearInterval(t); onDone?.(); return plain.length; } return x + 2; }), speed);
    return () => clearInterval(t);
  }, [text]);
  if (n >= plain.length) return <Text style={style}>{text.split('**').map((p, i) => (i % 2 ? <Text key={i} style={{ color: '#F0C690', fontWeight: '800' }}>{p}</Text> : p))}</Text>;
  return <Text style={style}>{plain.slice(0, n)}</Text>;
}
