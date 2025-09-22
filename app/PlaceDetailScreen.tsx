import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, Image, StyleSheet, TouchableOpacity, TextInput, Alert, Modal } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../src/lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import type { Souvenir, Place } from '../types';

interface Itinerary {
  id: string;
  day: number;
  description: string;
  place_id: string;
}

interface Booking {
  id: string;
  user_id: string;
  place_id: string;
  booking_date: string;
  number_of_people: number;
  special_requests?: string;
  status: string;
  created_at: string;
}

export default function PlaceDetailScreen() {
  const { placeId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { addToCart } = useCart();

  const [place, setPlace] = useState<Place | null>(null);
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [souvenirs, setSouvenirs] = useState<Souvenir[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLogged, setHasLogged] = useState(false);
  const [hasBooked, setHasBooked] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);

  const [starRating, setStarRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  
  // Booking form state
  const [bookingDate, setBookingDate] = useState('');
  const [numberOfPeople, setNumberOfPeople] = useState('1');
  const [specialRequests, setSpecialRequests] = useState('');
  const [isBooking, setIsBooking] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (placeId) {
        console.log('useFocusEffect triggered with placeId:', placeId);
        const fetchAll = async () => {
          try {
            // Set a timeout to prevent infinite loading
            const timeoutPromise = new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Request timeout')), 10000)
            );
            
            const fetchPromise = Promise.all([
              fetchPlaceDetails(),
              fetchItineraries(),
              fetchSouvenirs(),
              checkLogged(),
              checkBooked(),
            ]);
            
            await Promise.race([fetchPromise, timeoutPromise]);
          } catch (error) {
            console.error('Error fetching place details or related data:', error);
            Alert.alert('Error', 'Failed to load place details. Please try again.');
            setLoading(false);
          }
        };
        fetchAll();
      } else {
        console.log('No placeId provided to useFocusEffect');
        setLoading(false);
      }
    }, [placeId])
  );
  

  async function fetchPlaceDetails() {
    console.log('Fetching place details for ID:', placeId);
    if (!placeId) {
      console.error('No placeId provided');
      setLoading(false);
      return;
    }
    
    const { data, error } = await supabase.from('places').select('*').eq('id', placeId).single();
    console.log('Place fetch result:', { data, error });
    
    if (error) {
      console.error('Supabase error:', error);
      Alert.alert('Error', `Failed to load place details: ${error.message}`);
      setLoading(false);
    } else if (!data) {
      console.error('No place data found');
      Alert.alert('Error', 'Place not found');
      setLoading(false);
    } else {
      console.log('Place loaded successfully:', data.name);
      setPlace(data);
      setLoading(false);
    }
  }

  async function fetchItineraries() {
    const { data, error } = await supabase
      .from('itineraries')
      .select('*')
      .eq('place_id', placeId)
      .order('day', { ascending: true });
    if (!error && data) setItineraries(data);
  }

  async function fetchSouvenirs() {
    const { data, error } = await supabase.from('souvenirs').select('*').eq('place_id', placeId);
    if (!error && data) setSouvenirs(data);
  }

  async function checkLogged() {
    if (!user || !placeId) return;
    const { data } = await supabase
      .from('diary')
      .select('id')
      .eq('user_id', user.id)
      .eq('place_id', placeId)
      .maybeSingle();
    setHasLogged(!!data);
  }

  async function checkBooked() {
    if (!user || !placeId) return;
    const { data } = await supabase
      .from('bookings')
      .select('id')
      .eq('user_id', user.id)
      .eq('place_id', placeId)
      .maybeSingle();
    setHasBooked(!!data);
  }

  async function handleBooking() {
    if (!user) return Alert.alert('Login required', 'Please log in to book this experience.');
    if (!bookingDate) return Alert.alert('Date required', 'Please select a booking date.');
    if (!numberOfPeople || parseInt(numberOfPeople) < 1) return Alert.alert('Invalid number', 'Please enter a valid number of people.');

    setIsBooking(true);
    
    try {
      const values = {
        user_id: user.id,
        place_id: placeId,
        booking_date: bookingDate,
        number_of_people: parseInt(numberOfPeople),
        special_requests: specialRequests || null,
        status: 'confirmed',
        created_at: new Date().toISOString(),
      };

      const { data, error } = await supabase.from('bookings').insert(values).select();

      if (error) {
        console.error('Booking insert error:', error);
        Alert.alert(
          'Error booking experience',
          `An error occurred: "${error.message}".\nCheck console for details.`
        );
      } else {
        console.log('Booking success:', data);
        setHasBooked(true);
        setShowBookingModal(false);
        Alert.alert(
          'Booking Confirmed!', 
          `Your experience at ${place?.name} has been booked for ${bookingDate}.\n\nNumber of people: ${numberOfPeople}${specialRequests ? `\nSpecial requests: ${specialRequests}` : ''}`,
          [{ text: 'Great!', style: 'default' }]
        );
        
        // Reset form
        setBookingDate('');
        setNumberOfPeople('1');
        setSpecialRequests('');
      }
    } catch (error) {
      console.error('Unexpected error during booking:', error);
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
    } finally {
      setIsBooking(false);
    }
  }

  function getNextAvailableDates() {
    const dates = [];
    const today = new Date();
    for (let i = 1; i <= 30; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      dates.push(date.toISOString().split('T')[0]);
    }
    return dates;
  }

  async function handleLog() {
    if (!user) return Alert.alert('Login required', 'Please log in to save your visit.');
    if (hasLogged) return Alert.alert('Already logged', 'This place is already in your diary.');
    if (starRating < 1) return Alert.alert('Rating required', 'Please add a star rating.');

    const values = {
      user_id: user.id,
      place_id: placeId,
      rating: starRating,
      notes: reviewText || null,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('diary').insert(values).select();

    if (error) {
      console.error('Diary insert error DETAILS:', error);
      Alert.alert(
        'Error saving log',
        `An error occurred: "${error.message}".\nCheck console for details.`
      );
    } else {
      console.log('Diary insert success:', data);
      setHasLogged(true);
      Alert.alert('Success', 'Your visit has been saved!');
    }
  }

  function renderStarRating() {
    return (
      <View style={styles.starContainer}>
        {[1, 2, 3, 4, 5].map((s) => (
          <TouchableOpacity key={s} onPress={() => setStarRating(s)}>
            <Text style={[styles.star, starRating >= s && styles.starSelected]}>★</Text>
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  function handleAddToCart(item: Souvenir) {
    addToCart(item);
    Alert.alert('Added to Cart', `${item.name} has been added.`, [
      { text: 'Go to Cart', onPress: () => router.push('/CartScreen') },
      { text: 'Continue', style: 'cancel' },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Text>Loading place details...</Text>
        <Text style={styles.debugText}>PlaceId: {placeId || 'undefined'}</Text>
        <Text style={styles.debugText}>User: {user ? 'Logged in' : 'Not logged in'}</Text>
      </View>
    );
  }

  if (!place) {
    return (
      <View style={styles.center}>
        <Text>Place not found</Text>
        <Text style={styles.debugText}>PlaceId: {placeId || 'undefined'}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => setLoading(true)}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Image source={{ uri: place.image }} style={styles.image} />
      <Text style={styles.title}>{place.name}</Text>
      <Text style={styles.description}>{place.description}</Text>

      <Text style={styles.sectionHeader}>Itinerary</Text>
      {itineraries.length ? (
        itineraries.map((i) => (
          <Text key={i.id} style={styles.itineraryItem}>Day {i.day}: {i.description}</Text>
        ))
      ) : (
        <Text style={styles.subtleText}>No itinerary available.</Text>
      )}

      <Text style={styles.sectionHeader}>Book Your Experience</Text>
      {hasBooked ? (
        <View style={styles.bookedContainer}>
          <Text style={styles.bookedText}>✓ Experience Booked!</Text>
          <Text style={styles.bookedSubtext}>You have a confirmed booking for this place.</Text>
        </View>
      ) : (
        <View>
          <TouchableOpacity 
            style={styles.bookButton} 
            onPress={() => setShowBookingModal(true)}
          >
            <Text style={styles.bookButtonText}>Book Experience</Text>
          </TouchableOpacity>
          <Text style={styles.bookingInfo}>
            Book your visit to this amazing place and get notified about your upcoming experience!
          </Text>
        </View>
      )}

      <Text style={styles.sectionHeader}>Log Your Visit</Text>
      {hasLogged ? (
        <Text style={styles.loggedText}>You already logged your visit here!</Text>
      ) : (
        <>
          {renderStarRating()}
          <TextInput
            style={styles.reviewInput}
            placeholder="Add a review (optional)"
            multiline
            value={reviewText}
            onChangeText={setReviewText}
          />
          <TouchableOpacity style={styles.logButton} onPress={handleLog}>
            <Text style={styles.logButtonText}>Log Visit</Text>
          </TouchableOpacity>
        </>
      )}

      <Text style={styles.sectionHeader}>Souvenirs</Text>
      {souvenirs.length ? (
        souvenirs.map((item) => (
          <View key={item.id} style={styles.souvenirCard}>
            <Image source={{ uri: item.image }} style={styles.souvenirImage} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.souvenirName}>{item.name}</Text>
              <Text style={styles.souvenirPrice}>${item.price.toFixed(2)}</Text>
            </View>
            <TouchableOpacity
              style={styles.addToCartButton}
              onPress={() => handleAddToCart(item)}
            >
              <Text style={styles.addToCartText}>Add to Cart</Text>
            </TouchableOpacity>
          </View>
        ))
      ) : (
        <Text style={styles.subtleText}>No souvenirs available.</Text>
      )}

      <Modal
        visible={showBookingModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowBookingModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Book Experience</Text>
            <Text style={styles.modalLabel}>Select Date:</Text>
            <View style={styles.datePickerContainer}>
              {getNextAvailableDates().slice(0, 7).map((date) => (
                <TouchableOpacity
                  key={date}
                  style={[
                    styles.dateOption,
                    bookingDate === date && styles.dateOptionSelected
                  ]}
                  onPress={() => setBookingDate(date)}
                >
                  <Text style={[
                    styles.dateOptionText,
                    bookingDate === date && styles.dateOptionTextSelected
                  ]}>
                    {new Date(date).toLocaleDateString('en-US', { 
                      month: 'short', 
                      day: 'numeric' 
                    })}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.modalLabel}>Number of People:</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="1"
              value={numberOfPeople}
              onChangeText={setNumberOfPeople}
              keyboardType="numeric"
            />
            <Text style={styles.modalLabel}>Special Requests (optional):</Text>
            <TextInput
              style={[styles.modalInput, { minHeight: 80, textAlignVertical: 'top' }]}
              placeholder="Any special requirements or requests..."
              value={specialRequests}
              onChangeText={setSpecialRequests}
              multiline
            />
            <TouchableOpacity
              style={styles.modalButton}
              onPress={handleBooking}
              disabled={isBooking}
            >
              <Text style={styles.modalButtonText}>
                {isBooking ? 'Booking...' : 'Confirm Booking'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowBookingModal(false)}
            >
              <Text style={styles.modalCancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 15, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: 220, borderRadius: 10 },
  title: { fontSize: 26, fontWeight: 'bold', marginTop: 15 },
  description: { fontSize: 16, color: '#444', marginTop: 8 },
  sectionHeader: { fontSize: 22, fontWeight: 'bold', marginTop: 20 },
  itineraryItem: { fontSize: 16, marginVertical: 4 },
  loggedText: { fontSize: 16, color: 'green', marginVertical: 10 },
  subtleText: { fontSize: 16, color: '#666', marginVertical: 8 },
  starContainer: { flexDirection: 'row', marginVertical: 10 },
  star: { fontSize: 28, color: '#ccc', marginRight: 5 },
  starSelected: { color: '#FFD700' },
  reviewInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
    minHeight: 60,
    marginBottom: 10,
    textAlignVertical: 'top',
  },
  logButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  logButtonText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  souvenirCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f2f2f2',
    borderRadius: 8,
    padding: 10,
    marginVertical: 8,
  },
  souvenirImage: { width: 60, height: 60, borderRadius: 6, backgroundColor: '#ccc' },
  souvenirName: { fontSize: 16, fontWeight: 'bold' },
  souvenirPrice: { fontSize: 14, color: '#4CAF50', marginTop: 4 },
  addToCartButton: {
    backgroundColor: '#007bff',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  addToCartText: { color: 'white', fontWeight: 'bold' },
  debugText: { fontSize: 12, color: '#666', marginTop: 5 },
  retryButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 15,
  },
  retryButtonText: { color: 'white', fontSize: 16, fontWeight: '600' },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 10,
    padding: 20,
    width: '80%',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 24, fontWeight: 'bold', marginBottom: 15 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
    width: '100%',
    fontSize: 16,
  },
  modalButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    width: '100%',
    marginBottom: 10,
  },
  modalButtonText: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  modalCancelButton: {
    backgroundColor: '#dc3545',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    width: '100%',
  },
  modalCancelButtonText: { color: 'white', fontSize: 18, fontWeight: 'bold' },
  bookedContainer: {
    backgroundColor: '#e0f2f7',
    borderRadius: 8,
    padding: 15,
    marginVertical: 10,
    alignItems: 'center',
  },
  bookedText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#007bff',
    marginBottom: 5,
  },
  bookedSubtext: {
    fontSize: 14,
    color: '#333',
  },
  bookButton: {
    backgroundColor: '#007bff',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  bookButtonText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  modalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 15,
    marginBottom: 5,
    alignSelf: 'flex-start',
  },
  datePickerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: 15,
  },
  dateOption: {
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ccc',
    marginHorizontal: 5,
    marginVertical: 5,
  },
  dateOptionSelected: {
    backgroundColor: '#007bff',
    borderColor: '#007bff',
  },
  dateOptionText: {
    fontSize: 14,
    color: '#333',
  },
  dateOptionTextSelected: {
    color: 'white',
  },
  bookingInfo: {
    fontSize: 14,
    color: '#555',
    marginTop: 10,
    textAlign: 'center',
  },
});
