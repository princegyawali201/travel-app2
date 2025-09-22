import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import Layout from './app/(tabs)/_layout';
import { AuthProvider } from './context/AuthContext';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function App() {
  return (
    <SafeAreaProvider>

    <AuthProvider>
      <NavigationContainer>
        <Layout />
      </NavigationContainer>
    </AuthProvider>
    </SafeAreaProvider>
  );
}
