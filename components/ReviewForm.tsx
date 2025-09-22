import React from 'react';
import { View, TextInput, Button, StyleSheet } from 'react-native';

type ReviewFormProps = {
  review: string;
  setReview: (text: string) => void;
  onSave: (reviewText: string) => void;
};

export const ReviewForm: React.FC<ReviewFormProps> = ({ review, setReview, onSave }) => {
  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        placeholder="Write your review here..."
        value={review}
        onChangeText={setReview}
        multiline
      />
      <Button title="Save Review" onPress={() => onSave(review)} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 10,
  },
  input: {
    height: 80,
    borderColor: '#ccc',
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
    textAlignVertical: 'top',
  },
});
