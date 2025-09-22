import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';

interface PlaceholderImageProps {
  width: number;
  height: number;
  text: string;
  backgroundColor?: string;
  style?: ViewStyle;
}

export const PlaceholderImage = ({
  width,
  height,
  text,
  backgroundColor = '#e0e0e0',
  style,
}: PlaceholderImageProps) => {
  return (
    <View
      style={[
        styles.container,
        {
          width,
          height,
          backgroundColor,
        },
        style,
      ]}
    >
      <Text style={styles.text}>{text}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  text: {
    color: '#666',
    fontSize: 16,
    textAlign: 'center',
    padding: 10,
  },
}); 