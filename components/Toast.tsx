import { colors } from '@/constants/AppColors';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

export interface ToastProps {
  visible: boolean;
  message: string;
  type?: 'error' | 'warning' | 'info' | 'success';
  duration?: number;
  onDismiss: () => void;
}

export default function Toast({
  visible,
  message,
  type = 'error',
  duration = 3000,
  onDismiss,
}: ToastProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    let timer: NodeJS.Timeout;

    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
      ]).start();

      timer = setTimeout(() => {
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 0,
            duration: 250,
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 20,
            duration: 250,
            useNativeDriver: true,
          }),
        ]).start(() => {
          onDismiss();
        });
      }, duration);
    } else {
      opacity.setValue(0);
      translateY.setValue(20);
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [visible, message, duration, onDismiss, opacity, translateY]);

  if (!visible) return null;

  const iconName =
    type === 'error'
      ? 'cloud-offline-outline'
      : type === 'warning'
      ? 'warning-outline'
      : type === 'success'
      ? 'checkmark-circle-outline'
      : 'information-circle-outline';

  const iconColor =
    type === 'error'
      ? colors.danger
      : type === 'warning'
      ? colors.warning
      : type === 'success'
      ? colors.primary
      : colors.accentBlue;

  return (
    <Animated.View
      style={[
        styles.toastContainer,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
      pointerEvents="none"
    >
      <View style={[styles.toastContent, { borderColor: iconColor }]}>
        <Ionicons name={iconName} size={20} color={iconColor} style={styles.icon} />
        <Text style={styles.messageText} numberOfLines={2}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    bottom: 30,
    left: 20,
    right: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99999,
    elevation: 10,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    maxWidth: '100%',
  },
  icon: {
    marginRight: 10,
  },
  messageText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
});
