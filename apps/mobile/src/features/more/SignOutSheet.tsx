import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { M } from './theme';

export function SignOutSheet({
  visible,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,18,12,.5)' }} onPress={onClose} />
      <View
        style={{
          backgroundColor: M.bg,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          padding: 20,
          paddingBottom: 34,
        }}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 40,
            height: 4,
            borderRadius: 9,
            backgroundColor: M.line,
            marginBottom: 14,
          }}
        />
        <Text style={{ fontSize: 20, fontWeight: '800', color: M.ink }}>Sign out?</Text>
        <Text style={{ color: M.muted, marginTop: 4, marginBottom: 16 }}>
          This signs out of the branch desk on this device. Unsent bills stay saved.
        </Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable
            onPress={onClose}
            style={{
              flex: 1,
              height: 50,
              borderRadius: 14,
              backgroundColor: M.greenSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontWeight: '800', color: M.green }}>Stay</Text>
          </Pressable>
          <Pressable
            onPress={onConfirm}
            style={{
              flex: 1,
              height: 50,
              borderRadius: 14,
              backgroundColor: M.red,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontWeight: '800', color: '#fff' }}>Sign out</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
