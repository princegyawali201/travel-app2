import React, { useState } from 'react';
import { View, Button, StyleSheet, Text } from 'react-native';

type LogFormProps = {
  onSave: (rating: number) => void;
};

export const LogForm: React.FC<LogFormProps> = ({ onSave }) => {
  const [rating, setRating] = useState(0);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Rate your experience:</Text>
      <View style={styles.ratingContainer}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Text
            key={star}
            style={[styles.star, rating >= star ? styles.selectedStar : undefined]}
            onPress={() => setRating(star)}
          >
            ★
          </Text>
        ))}
      </View>
      <Button title="Save Log" onPress={() => onSave(rating)} disabled={rating === 0} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 10,
  },
  label: {
    fontSize: 16,
    marginBottom: 8,
  },
  ratingContainer: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  star: {
    fontSize: 32,
    color: '#ccc',
    marginHorizontal: 4,
  },
  selectedStar: {
    color: '#FFD700',
  },
});
