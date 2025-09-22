import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Image, ActivityIndicator, Alert } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { useCart } from '../../context/CartContext';
import type { Souvenir } from '../../types';

export default function SouvenirsScreen() {
  const [souvenirs, setSouvenirs] = useState<Souvenir[]>([]);
  const [loading, setLoading] = useState(true);
  const { addToCart } = useCart();

  useEffect(() => {
    async function fetchSouvenirs() {
      setLoading(true);
      const { data, error } = await supabase
        .from('souvenirs')
        .select('*');

      if (error) {
        Alert.alert('Error', 'Failed to fetch souvenirs.');
        setSouvenirs([]);
      } else {
        setSouvenirs(data || []);
      }
      setLoading(false);
    }
    fetchSouvenirs();
  }, []);

  if (loading) {
    return (
      <View style={[styles.center, styles.container]}>
        <ActivityIndicator size="large" color="#333" />
        <Text>Loading souvenirs...</Text>
      </View>
    );
  }

  if (souvenirs.length === 0) {
    return (
      <View style={[styles.center, styles.container]}>
        <Text>No souvenirs available.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={souvenirs}
      keyExtractor={(item) => item.id.toString()}
      contentContainerStyle={styles.listContainer}
      renderItem={({ item }) => (
        <View style={styles.card}>
          {item.image ? (
            <Image source={{ uri: item.image }} style={styles.image} />
          ) : (
            <View style={[styles.image, styles.placeholder]}>
              <Text>No Image</Text>
            </View>
          )}
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.price}>${item.price.toFixed(2)}</Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => {
              addToCart(item);
              Alert.alert('Added to Cart', `${item.name} has been added.`);
            }}
          >
            <Text style={styles.addButtonText}>Add to Cart</Text>
          </TouchableOpacity>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContainer: { padding: 15 },
  card: {
    backgroundColor: 'white',
    borderRadius: 12,
    marginBottom: 15,
    padding: 15,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  image: { width: 120, height: 90, borderRadius: 8, marginBottom: 10, backgroundColor: '#eee' },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  name: { fontSize: 18, fontWeight: 'bold', marginBottom: 5 },
  price: { fontSize: 16, fontWeight: '600', marginBottom: 10 },
  addButton: {
    backgroundColor: '#007bff',
    paddingVertical: 10,
    paddingHorizontal: 25,
    borderRadius: 8,
  },
  addButtonText: { color: 'white', fontWeight: 'bold' },
});
