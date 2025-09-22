import AsyncStorage from '@react-native-async-storage/async-storage';

const RECENT_PLACES_KEY = 'recentPlaces';

export async function savePlaceToHistory(placeId: string): Promise<void> {
  try {
    const jsonValue = await AsyncStorage.getItem(RECENT_PLACES_KEY);
    let recentPlaces: string[] = jsonValue != null ? JSON.parse(jsonValue) : [];

    recentPlaces = recentPlaces.filter(id => id !== placeId);
    recentPlaces.unshift(placeId);

    if (recentPlaces.length > 10) {
      recentPlaces = recentPlaces.slice(0, 10);
    }

    await AsyncStorage.setItem(RECENT_PLACES_KEY, JSON.stringify(recentPlaces));
  } catch (e) {
    console.error('Error saving place to history', e);
  }
}

export async function getRecentHistory(): Promise<string[]> {
  try {
    const jsonValue = await AsyncStorage.getItem(RECENT_PLACES_KEY);
    return jsonValue != null ? JSON.parse(jsonValue) : [];
  } catch (e) {
    console.error('Failed to get recent history:', e);
    return [];
  }
}
