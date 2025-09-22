import { supabase } from '../src/lib/supabase';
import type { Place } from '../types';

export async function fetchContentBasedRecommendations(currentPlaceId: string): Promise<Place[]> {
  const { data: currentPlace, error: errPlace } = await supabase
    .from('places')
    .select('id, type, features')
    .eq('id', currentPlaceId)
    .single();

  if (errPlace || !currentPlace) {
    console.error('Error fetching current place:', errPlace);
    return [];
  }

  const { type, features } = currentPlace;

  const { data: recommendations, error } = await supabase
    .from('places')
    .select('*')
    .neq('id', currentPlaceId)
    .eq('type', type)
    .filter('features', 'cs', features) // this checks if the current place's features are contained in the other places
    .limit(10);

  if (error) {
    console.error('Error fetching content-based recommendations:', error);
    return [];
  }

  return recommendations || [];
}
