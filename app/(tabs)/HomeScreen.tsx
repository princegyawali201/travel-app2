import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, Dimensions, Image,
  ActivityIndicator, Alert, TouchableOpacity
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import type { Place } from '../../types';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.9;

export default function HomeScreen() {
  const router = useRouter();
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchPlaces() {
      setLoading(true);
      const { data, error } = await supabase
        .from('places')
        .select('*')
        .limit(20);

      if (error) {
        Alert.alert('Error', 'Failed to fetch places from database.');
        setPlaces([]);
      } else if (data) {
        setPlaces(data);
      }
      setLoading(false);
    }

    fetchPlaces();
  }, []);

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#333" />
        <Text>Loading places...</Text>
      </View>
    );
  }

  if (places.length === 0) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text>No places found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Places to Visit</Text>
      <FlatList
        data={places}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => router.push({
              pathname: '/PlaceDetailScreen',
              params: { placeId: item.id }
            })}
          >
            {item.image ? (
              <Image
                source={{ uri: item.image }}
                style={styles.image}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.image, styles.placeholder]}>
                <Text style={styles.placeholderText}>No Image</Text>
              </View>
            )}
            <View style={styles.cardContent}>
              <Text style={styles.placeName}>{item.name}</Text>
              <Text style={styles.description} numberOfLines={3}>{item.description}</Text>
              <Text style={styles.viewDetails}>View Details</Text>
            </View>
          </TouchableOpacity>
        )}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  center: { justifyContent: 'center', alignItems: 'center' },
  header: { fontSize: 28, fontWeight: 'bold', padding: 20, color: '#333' },
  listContainer: { padding: 10, paddingBottom: 20 },
  card: {
    backgroundColor: 'white',
    borderRadius: 15,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
    width: CARD_WIDTH,
    alignSelf: 'center',
  },
  image: {
    width: '100%',
    height: 200,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    backgroundColor: '#ddd',
  },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  placeholderText: { color: '#888', fontSize: 16 },
  cardContent: { padding: 15 },
  placeName: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  description: { fontSize: 16, color: '#666', marginBottom: 10 },
  viewDetails: { color: '#007bff', fontWeight: 'bold', fontSize: 16 },
});
