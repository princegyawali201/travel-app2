import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import { FontAwesome } from '@expo/vector-icons';
import { supabase } from '../../src/lib/supabase';
import { router } from 'expo-router';

interface Place {
  id: string;
  name: string;
  type: string;
  description: string;
}

const { width } = Dimensions.get('window');

export default function QRScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [facing, setFacing] = useState<CameraType>('back');

  useEffect(() => {
    fetchPlaces();
  }, []);

  const fetchPlaces = async () => {
    try {
      const { data, error } = await supabase
        .from('places')
        .select('id, name, type, description')
        .order('name');

      if (error) {
        console.error('Error fetching places:', error);
        Alert.alert('Error', 'Failed to load places for demo.');
      } else {
        setPlaces(data || []);
      }
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBarCodeScanned = ({ data }: { type: string; data: string }) => {
    if (scanned) return;

    setScanned(true);
    setCameraEnabled(false);

    let placeId = data.trim();
    if (placeId.includes('travel_diary_place_id:')) {
      placeId = placeId.split('travel_diary_place_id:')[1].trim();
    }

    const place = places.find(p => p.id === placeId);
    if (place) {
      Alert.alert(
        'QR Code Scanned!',
        `Found: ${place.name}\n\nWould you like to view details?`,
        [
          { text: 'Cancel', onPress: () => resetScanner() },
          {
            text: 'View Details',
            onPress: () => navigateToPlace(placeId),
          },
        ]
      );
    } else {
      Alert.alert(
        'Invalid QR Code',
        `This QR code does not contain a valid place ID.\n\nScanned data: ${data}`,
        [{ text: 'OK', onPress: () => resetScanner() }]
      );
    }
  };

  const navigateToPlace = (placeId: string) => {
    try {
      router.push({
        pathname: '/PlaceDetailScreen',
        params: { placeId }
      });
    } catch (error) {
      console.error('Navigation error:', error);
      Alert.alert('Error', 'Unable to navigate to place details');
    }
  };

  const resetScanner = () => {
    setScanned(false);
    setCameraEnabled(true);
  };

  const renderCameraView = () => {
    if (!permission) {
      return (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#4CAF50" />
          <Text style={styles.loadingText}>Requesting camera permission...</Text>
        </View>
      );
    }

    if (!permission.granted) {
      return (
        <View style={styles.centerContainer}>
          <FontAwesome name="camera" size={64} color="#ccc" />
          <Text style={styles.errorText}>No access to camera</Text>
          <TouchableOpacity style={styles.retryButton} onPress={requestPermission}>
            <Text style={styles.retryButtonText}>Request Permission</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.cameraContainer}>
        {cameraEnabled ? (
          <>
            <CameraView
              style={styles.camera}
              facing={facing}
              onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
              barcodeScannerSettings={{
                barcodeTypes: ['qr'],
              }}
            />
            <View style={styles.overlay}>
              <View style={styles.scanFrame} />
              <Text style={styles.scanText}>Position QR code within the frame</Text>
            </View>
          </>
        ) : (
          <View style={styles.centerContainer}>
            <FontAwesome name="qrcode" size={64} color="#4CAF50" />
            <Text style={styles.scannedText}>QR Code Scanned!</Text>
            <TouchableOpacity style={styles.scanAgainButton} onPress={resetScanner}>
              <Text style={styles.scanAgainButtonText}>Scan Again</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const renderDemoSection = () => (
    <View style={styles.demoSection}>
      <Text style={styles.demoTitle}>
        <FontAwesome name="cog" size={16} color="#666" /> Demo Access
      </Text>
      <Text style={styles.demoSubtitle}>
        Quick access to places for demonstration
      </Text>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color="#4CAF50" />
          <Text style={styles.loadingText}>Loading places...</Text>
        </View>
      ) : (
        <ScrollView style={styles.placesContainer} showsVerticalScrollIndicator={false}>
          {places.map((place) => (
            <TouchableOpacity
              key={place.id}
              style={styles.placeCard}
              onPress={() => router.push({
                pathname: '/PlaceDetailScreen',
                params: { placeId: place.id }
              })}
            >
              <View style={styles.placeInfo}>
                <Text style={styles.placeName}>{place.name}</Text>
                <Text style={styles.placeType}>{place.type}</Text>
                <Text style={styles.placeDescription} numberOfLines={2}>
                  {place.description}
                </Text>
              </View>
              <FontAwesome name="chevron-right" size={16} color="#ccc" />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>QR Scanner</Text>
        <Text style={styles.subtitle}>Scan QR codes to discover places</Text>
      </View>

      {renderCameraView()}
      {renderDemoSection()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  header: {
    padding: 20,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e1e1e1',
  },
  title: { fontSize: 24, fontWeight: 'bold', color: '#333', textAlign: 'center' },
  subtitle: { fontSize: 16, color: '#666', textAlign: 'center', marginTop: 4 },
  cameraContainer: {
    flex: 1,
    maxHeight: 300,
    margin: 16,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  camera: { flex: 1 },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center', alignItems: 'center',
  },
  scanFrame: {
    width: 200, height: 200, borderWidth: 2, borderColor: '#4CAF50',
    borderRadius: 12, backgroundColor: 'transparent',
  },
  scanText: {
    color: 'white', fontSize: 16, marginTop: 20, textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)', padding: 10, borderRadius: 8,
  },
  centerContainer: {
    flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  loadingText: { fontSize: 16, color: '#666', marginTop: 12 },
  errorText: { fontSize: 18, color: '#666', marginTop: 12, textAlign: 'center' },
  retryButton: {
    backgroundColor: '#4CAF50', paddingHorizontal: 20,
    paddingVertical: 12, borderRadius: 8, marginTop: 20,
  },
  retryButtonText: { color: 'white', fontSize: 16, fontWeight: '600' },
  scannedText: { fontSize: 18, color: '#4CAF50', marginTop: 12, fontWeight: '600' },
  scanAgainButton: {
    backgroundColor: '#007AFF', paddingHorizontal: 20,
    paddingVertical: 12, borderRadius: 8, marginTop: 20,
  },
  scanAgainButtonText: { color: 'white', fontSize: 16, fontWeight: '600' },
  demoSection: {
    flex: 1, backgroundColor: 'white', margin: 16,
    borderRadius: 12, padding: 16, elevation: 3,
  },
  demoTitle: { fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 4 },
  demoSubtitle: { fontSize: 14, color: '#666', marginBottom: 16 },
  loadingContainer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 20,
  },
  placesContainer: { maxHeight: 200 },
  placeCard: {
    flexDirection: 'row', alignItems: 'center', padding: 12,
    marginBottom: 8, backgroundColor: '#f8f9fa', borderRadius: 8,
    borderWidth: 1, borderColor: '#e1e1e1',
  },
  placeInfo: { flex: 1 },
  placeName: { fontSize: 16, fontWeight: '600', color: '#333', marginBottom: 2 },
  placeType: { fontSize: 12, color: '#4CAF50', fontWeight: '500', marginBottom: 4 },
  placeDescription: { fontSize: 14, color: '#666', lineHeight: 18 },
});
