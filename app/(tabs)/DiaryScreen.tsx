import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  Alert, Image, RefreshControl
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';

type DiaryEntry = {
  id: string;
  place_id: string;
  place_name: string;
  place_image?: string;
  rating: number;
  notes?: string;
  created_at: string;
};

export default function DiaryScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [logs, setLogs] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (user) {
        fetchLogs();
      }
    }, [user])
  );
  const fetchLogs = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('diary')
      .select(`
        id, rating, notes, created_at, place_id,
        places ( name, image )
      `)
      .eq('user_id', user?.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Diary fetch error:', error.message);
      Alert.alert('Error', 'Could not load diary entries.');
    } else {
      const formatted = data.map((entry: any) => ({
        ...entry,
        place_name: entry.places?.name ?? 'Unknown Place',
        place_image: entry.places?.image ?? '',
      }));
      setLogs(formatted);
    }
    setLoading(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchLogs();
    setRefreshing(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('diary').delete().eq('id', id);
    if (error) {
      Alert.alert('Error', 'Could not delete entry.');
    } else {
      setLogs((prev) => prev.filter((entry) => entry.id !== id));
    }
  };

  const renderStars = (rating: number) => (
    <View style={styles.starsContainer}>
      {[1, 2, 3, 4, 5].map((star) => (
        <FontAwesome
          key={star}
          name={star <= rating ? 'star' : 'star-o'}
          size={16}
          color={star <= rating ? '#FFD700' : '#ccc'}
          style={styles.star}
        />
      ))}
    </View>
  );

  const handleNavigate = (placeId: string) => {
    router.push({
      pathname: '/PlaceDetailScreen',
      params: { placeId }
    });
  };

  const renderItem = ({ item }: { item: DiaryEntry }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => handleNavigate(item.place_id)}
    >
      {item.place_image ? (
        <Image source={{ uri: item.place_image }} style={styles.image} />
      ) : null}
      <View style={styles.cardContent}>
        <Text style={styles.placeName}>{item.place_name}</Text>
        <Text style={styles.date}>
          {new Date(item.created_at).toDateString()}
        </Text>
        {renderStars(item.rating)}
        {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
        <TouchableOpacity onPress={() => handleDelete(item.id)}>
          <Text style={styles.deleteText}>🗑️ Remove Log</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Your Travel Diary</Text>
      {loading ? (
        <Text style={styles.message}>Loading...</Text>
      ) : logs.length === 0 ? (
        <Text style={styles.message}>No diary entries yet.</Text>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.list}
          renderItem={renderItem}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    fontSize: 28,
    fontWeight: 'bold',
    padding: 20,
    color: '#333',
  },
  message: {
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
    color: '#888',
  },
  list: { padding: 10, paddingBottom: 40 },
  card: {
    backgroundColor: 'white',
    borderRadius: 15,
    marginBottom: 20,
    overflow: 'hidden',
    elevation: 4,
  },
  image: {
    width: '100%',
    height: 180,
  },
  cardContent: {
    padding: 15,
  },
  placeName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  date: {
    fontSize: 14,
    color: '#777',
    marginBottom: 5,
  },
  notes: {
    fontSize: 16,
    color: '#444',
    marginTop: 5,
  },
  starsContainer: {
    flexDirection: 'row',
    marginVertical: 5,
  },
  star: { marginRight: 4 },
  deleteText: {
    color: 'red',
    fontWeight: 'bold',
    marginTop: 10,
  },
});
