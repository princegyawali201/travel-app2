import { supabase } from '../src/lib/supabase';
import type { Place } from '../types';

/**
 * Fetch content-based recommendations from Supabase
 * @param currentPlaceId - current viewed place id (string)
 * @returns array of recommended places (Place[])
 */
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

  // Fetch other places with same type or overlapping features
  // Use Postgres array operators && (overlap) to compare features arrays
  const { data: recommendations, error } = await supabase
    .from('places')
    .select('*')
    .neq('id', currentPlaceId)
    .or(`type.eq.${type},features&&.{${features.join(',')}}`)
    .limit(10);

  if (error) {
    console.error('Error fetching content-based recommendations:', error);
    return [];
  }

  return recommendations || [];
}
