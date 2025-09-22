import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { FontAwesome } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import HomeScreen from '../(tabs)/HomeScreen';
import PlaceDetailScreen from '../PlaceDetailScreen';
import SouvenirsScreen from '../(tabs)/SouvenirScreen';
import DiaryScreen from '../(tabs)/DiaryScreen';
import CartScreen from './CartScreen';
import RecommendationScreen from './RecommendationScreen';
import QRScannerScreen from './QRScannerScreen'; // ✅ added import

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

type RootStackParamList = {
  'Place Detail': { placeId: string };
};

function HomeStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="HomeScreen"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

export default function Layout() {
  const { user, loading } = useAuth();

  if (loading) return null;
  if (!user) return <Redirect href="/auth/Login" />;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom', 'left', 'right']}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ color, size }) => {
            const icons: Record<string, string> = {
              Home: 'home',
              Souvenirs: 'shopping-bag',
              Diary: 'book',
              Cart: 'shopping-cart',
              Recommendation: 'star',
              QRScanner: 'qrcode', // ✅ added icon for QR screen
            };
            return (
              <FontAwesome
                name={icons[route.name] as keyof typeof FontAwesome.glyphMap || 'circle'}
                size={size}
                color={color}
              />
            );
          },
          tabBarActiveTintColor: '#4CAF50',
          tabBarInactiveTintColor: 'gray',
          headerShown: false,
          tabBarStyle: {
            height: 60,
            paddingBottom: 5,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: '#e1e1e1',
            backgroundColor: '#fff',
          },
          tabBarLabelStyle: {
            fontSize: 12,
            fontWeight: '600',
          },
        })}
      >
        <Tab.Screen
          name="Home"
          component={HomeStack}
          options={{ title: 'Home' }}
        />
        <Tab.Screen
          name="Souvenirs"
          component={SouvenirsScreen}
          options={{ title: 'Souvenirs' }}
        />
        <Tab.Screen
          name="Diary"
          component={DiaryScreen}
          options={{ title: 'Diary' }}
        />
        <Tab.Screen
          name="Cart"
          component={CartScreen}
          options={{ title: 'Cart' }}
        />
        <Tab.Screen
          name="Recommendation"
          component={RecommendationScreen}
          options={{ title: 'Recommendation' }}
        />
        <Tab.Screen
          name="QRScanner"
          component={QRScannerScreen}
          options={{ title: 'QR Scanner' }}
        />
      </Tab.Navigator>
    </SafeAreaView>
  );
}
