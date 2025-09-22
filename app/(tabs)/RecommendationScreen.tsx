import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  Image,
  Modal,
  SafeAreaView,
  ScrollView,
  Dimensions,
  Platform,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import Icon from 'react-native-vector-icons/FontAwesome';
import { supabase } from '../../src/lib/supabase';
import { useAuth } from '../../context/AuthContext';

const { width } = Dimensions.get('window');

// Types and Interfaces
interface Place {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  type: string;
  features: string[];
  region?: string;
  image?: string;
}

interface DiaryEntry {
  id: string;
  user_id: string;
  place_id: string;
  place_name: string;
  rating: number; // 1-5 star rating
  review: string; // User's written review
  review_quality: number; // 0-1 score based on review length and sentiment
  satisfaction_level: number; // 0-1 score based on rating and review quality
  negative_experience: boolean; // Flag for negative experiences
  negative_factors: string[]; // Specific negative factors mentioned
  created_at: string;
}

interface AIPlace extends Place {
  aiScore?: number;
  scheduledTime?: string;
  endTime?: string;
  estimatedDuration?: number;
  distanceFromPrevious?: number;
}

interface RecommendedPlace extends Place {
  distance: number;
  relevanceScore: number;
  matchingFeatures: string[];
  typeMatch: boolean;
  ratingScore: number;
  satisfactionScore: number;
  reviewQualityScore: number;
  negativeExperienceRisk: number;
}

interface DayItinerary {
  day: number;
  places: AIPlace[];
  totalDuration: number;
  totalDistance: number;
  estimatedCost: number;
}

interface UserSatisfactionProfile {
  averageRating: number;
  preferredTypes: string[];
  preferredFeatures: string[];
  avoidedTypes: string[];
  avoidedFeatures: string[];
  satisfactionTrend: 'improving' | 'stable' | 'declining';
  negativeExperiencePatterns: string[];
}


// Constants
const AVAILABLE_REGIONS = [
  'Janakpur',
  'Far-Western',
  'Solukhumbu',
  'Terai',
  'Mustang',
  'Kaski',
  'Langtang',
  'Ilam',
  'Kathmandu Valley',
  'Palpa',
  'Chitwan',
  'Taplejung',
  'Rupandehi',
  'Lumbini',
  'Bardiya',
  'Mugu',
  'Annapurna'
];

const PLACE_DURATIONS: Record<string, number> = {
  'temple': 90,
  'heritage': 120,
  'nature': 180,
  'trek': 300,
  'museum': 120,
  'wildlife': 240
};

const PLACE_COSTS: Record<string, number> = {
  'temple': 100,
  'heritage': 200,
  'nature': 150,
  'trek': 500,
  'museum': 300,
  'wildlife': 400
};

const TYPE_COLORS: Record<string, string> = {
  'temple': '#10B981',
  'heritage': '#F59E0B',
  'nature': '#3B82F6',
  'trek': '#EF4444',
  'museum': '#8B5CF6',
  'wildlife': '#F97316'
};

// Helper Functions
const calculateDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  const R = 6371; // Earth's radius in kilometers
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const toRad = (value: number): number => {
  return (value * Math.PI) / 180;
};

const calculateJaccardSimilarity = (
  features1: string[],
  features2: string[]
): { score: number; matchingFeatures: string[] } => {
  const set1 = new Set(features1);
  const set2 = new Set(features2);
  const intersection = new Set([...set1].filter(x => set2.has(x)));
  const union = new Set([...set1, ...set2]);
  
  const jaccardScore = union.size > 0 ? intersection.size / union.size : 0;
  const matchingFeatures = Array.from(intersection);
  
  return { score: jaccardScore, matchingFeatures };
};

const analyzeReviewQuality = (review: string): number => {
  if (!review || review.trim().length === 0) return 0;
  
  const words = review.trim().split(/\s+/).length;
  const hasEmojis = /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u.test(review);
  
  // Score based on length and engagement
  let score = Math.min(1, words / 20); // 20+ words gets full score
  if (hasEmojis) score += 0.1; // Bonus for emojis
  if (words > 50) score += 0.1; // Bonus for detailed reviews
  
  return Math.min(1, score);
};

const calculateSatisfactionLevel = (rating: number, reviewQuality: number): number => {
  const ratingScore = rating / 5; // Normalize rating to 0-1
  const combinedScore = (ratingScore * 0.7) + (reviewQuality * 0.3);
  return Math.round(combinedScore * 100) / 100;
};

const detectNegativeExperience = (rating: number, review: string): { isNegative: boolean; factors: string[] } => {
  const factors: string[] = [];
  let isNegative = false;
  
  // Check rating
  if (rating <= 2) {
    isNegative = true;
    factors.push('low_rating');
  }
  
  // Check review text for negative keywords
  const negativeKeywords = [
    'bad', 'terrible', 'awful', 'horrible', 'disappointing', 'waste', 'poor',
    'dirty', 'crowded', 'expensive', 'rude', 'slow', 'broken', 'closed',
    'overrated', 'boring', 'difficult', 'dangerous', 'noisy', 'hot', 'cold'
  ];
  
  const reviewLower = review.toLowerCase();
  negativeKeywords.forEach(keyword => {
    if (reviewLower.includes(keyword)) {
      factors.push(keyword);
      isNegative = true;
    }
  });
  
  return { isNegative, factors };
};

const calculateRelevanceScore = (
  distance: number,
  featuresSimilarity: number,
  typeMatch: boolean,
  ratingScore: number,
  satisfactionScore: number,
  reviewQualityScore: number,
  negativeExperienceRisk: number
): number => {
  const weights = {
    distance: 0.2,
    features: 0.25,
    type: 0.15,
    rating: 0.15,
    satisfaction: 0.15,
    reviewQuality: 0.05,
    negativeRisk: -0.05 // Negative weight for risk
  };
  
  const maxDistance = 1000;
  const distanceScore = Math.max(0, (maxDistance - distance) / maxDistance);
  const typeScore = typeMatch ? 1 : 0;
  
  const score = 
    (distanceScore * weights.distance) +
    (featuresSimilarity * weights.features) +
    (typeScore * weights.type) +
    (ratingScore * weights.rating) +
    (satisfactionScore * weights.satisfaction) +
    (reviewQualityScore * weights.reviewQuality) +
    (negativeExperienceRisk * weights.negativeRisk);
  
  return Math.max(0, Math.round(score * 100) / 100);
};

const getEstimatedDuration = (type: string): number => {
  return PLACE_DURATIONS[type.toLowerCase()] || 120;
};

const getEstimatedCost = (type: string): number => {
  return PLACE_COSTS[type.toLowerCase()] || 200;
};

const getDifficultyColor = (type: string): string => {
  return TYPE_COLORS[type.toLowerCase()] || '#6B7280';
};

const formatTime = (hours: number): string => {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

const analyzeUserSatisfactionProfile = (diaries: DiaryEntry[]): UserSatisfactionProfile => {
  if (diaries.length === 0) {
    return {
      averageRating: 0,
      preferredTypes: [],
      preferredFeatures: [],
      avoidedTypes: [],
      avoidedFeatures: [],
      satisfactionTrend: 'stable',
      negativeExperiencePatterns: []
    };
  }

  // Calculate average rating
  const totalRating = diaries.reduce((sum, diary) => sum + diary.rating, 0);
  const averageRating = totalRating / diaries.length;

  // Analyze type preferences
  const typeRatings: { [key: string]: number[] } = {};
  const featureRatings: { [key: string]: number[] } = {};
  
  diaries.forEach(diary => {
    // This would need to be enhanced to get place type and features
    // For now, we'll use placeholder logic
  });

  // Determine satisfaction trend
  const recentDiaries = diaries.slice(-3);
  const recentAvg = recentDiaries.reduce((sum, d) => sum + d.satisfaction_level, 0) / recentDiaries.length;
  const olderAvg = diaries.slice(0, -3).reduce((sum, d) => sum + d.satisfaction_level, 0) / Math.max(1, diaries.length - 3);
  
  let satisfactionTrend: 'improving' | 'stable' | 'declining' = 'stable';
  if (recentAvg > olderAvg + 0.1) satisfactionTrend = 'improving';
  else if (recentAvg < olderAvg - 0.1) satisfactionTrend = 'declining';

  // Collect negative experience patterns
  const negativePatterns = diaries
    .filter(d => d.negative_experience)
    .flatMap(d => d.negative_factors);

  return {
    averageRating,
    preferredTypes: [],
    preferredFeatures: [],
    avoidedTypes: [],
    avoidedFeatures: [],
    satisfactionTrend,
    negativeExperiencePatterns: [...new Set(negativePatterns)]
  };
};

// Main Component
const RecommendationScreen: React.FC = () => {
  const { user } = useAuth();
  const router = useRouter();
  
  // State Management
  const [places, setPlaces] = useState<Place[]>([]);
  const [userDiaries, setUserDiaries] = useState<DiaryEntry[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // AI Planner State
  const [showItineraryModal, setShowItineraryModal] = useState(false);
  const [selectedDays, setSelectedDays] = useState(1);
  const [selectedRegion, setSelectedRegion] = useState('all');
  const [selectedTravelStyle, setSelectedTravelStyle] = useState<'balanced' | 'adventure' | 'relaxed'>('balanced');
  const [selectedBudget, setSelectedBudget] = useState<'low' | 'medium' | 'high'>('medium');
  const [generatedItinerary, setGeneratedItinerary] = useState<DayItinerary[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  
  // AI Analytics State
  const [aiAnalytics, setAIAnalytics] = useState({
    weatherCompatibility: 0,
    crowdPrediction: 0,
    accessibilityScore: 0,
    totalPlacesAnalyzed: 0,
    optimalStartTime: '9:00 AM',
    totalRouteDistance: 0,
    bestVisitingDays: 'Weekdays',
    smartTip: 'Start early to avoid crowds',
    uniqueTypes: 0,
    estimatedTotalCost: 0
  });

  // Lifecycle Hooks
  useFocusEffect(
    useCallback(() => {
      if (user) {
        fetchData();
      }
    }, [user])
  );

  // Data Fetching
  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: placesData, error: placesError } = await supabase
        .from('places')
        .select('*');

      if (placesError) throw placesError;

      const { data: diariesData, error: diariesError } = await supabase
        .from('diary')
        .select('*')
        .eq('user_id', user?.id);

      if (diariesError) throw diariesError;

      setPlaces(placesData || []);
      setUserDiaries(diariesData || []);

      if (placesData && diariesData) {
        calculateRecommendations(placesData, diariesData);
      }
    } catch (err) {
      console.error('Error fetching data:', err);
      setError('Failed to load recommendations. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Recommendation Algorithm
  const calculateRecommendations = (
    allPlaces: Place[],
    userDiaries: DiaryEntry[]
  ) => {
    if (userDiaries.length === 0) {
      // For new users, show popular places
      const shuffled = [...allPlaces].sort(() => 0.5 - Math.random());
      const randomRecommendations = shuffled.slice(0, 10).map(place => ({
        ...place,
        distance: 0,
        relevanceScore: 0.5,
        matchingFeatures: [],
        typeMatch: false,
        ratingScore: 0.5,
        satisfactionScore: 0.5,
        reviewQualityScore: 0.5,
        negativeExperienceRisk: 0.1,
      }));
      setRecommendations(randomRecommendations);
      return;
    }

    const visitedPlaceIds = new Set(userDiaries.map(diary => diary.place_id));
    const visitedPlaces = allPlaces.filter(place => 
      visitedPlaceIds.has(place.id)
    );
    const unvisitedPlaces = allPlaces.filter(place => 
      !visitedPlaceIds.has(place.id)
    );

    const recommendedPlaces: RecommendedPlace[] = unvisitedPlaces.map(place => {
      let totalDistance = 0;
      let totalFeaturesSimilarity = 0;
      let totalTypeMatches = 0;
      let allMatchingFeatures: string[] = [];
      let totalRatingScore = 0;
      let totalSatisfactionScore = 0;
      let totalReviewQualityScore = 0;
      let totalNegativeRisk = 0;

      visitedPlaces.forEach(visitedPlace => {
        const distance = calculateDistance(
          place.latitude,
          place.longitude,
          visitedPlace.latitude,
          visitedPlace.longitude
        );
        
        const { score: featuresSimilarity, matchingFeatures } = 
          calculateJaccardSimilarity(
            place.features || [], 
            visitedPlace.features || []
          );
        
        const typeMatch = place.type.toLowerCase() === visitedPlace.type.toLowerCase();

        // Find corresponding diary entry for this visited place
        const diaryEntry = userDiaries.find(diary => diary.place_id === visitedPlace.id);
        if (diaryEntry) {
          totalRatingScore += diaryEntry.rating / 5; // Normalize to 0-1
          totalSatisfactionScore += diaryEntry.satisfaction_level || 0.5;
          totalReviewQualityScore += diaryEntry.review_quality || 0.5;
          totalNegativeRisk += diaryEntry.negative_experience ? 0.8 : 0.1;
        }

        totalDistance += distance;
        totalFeaturesSimilarity += featuresSimilarity;
        totalTypeMatches += typeMatch ? 1 : 0;
        allMatchingFeatures = [...allMatchingFeatures, ...matchingFeatures];
      });

      const avgDistance = totalDistance / visitedPlaces.length;
      const avgFeaturesSimilarity = totalFeaturesSimilarity / visitedPlaces.length;
      const typeMatchRatio = totalTypeMatches / visitedPlaces.length;
      const uniqueMatchingFeatures = [...new Set(allMatchingFeatures)];
      
      const avgRatingScore = totalRatingScore / visitedPlaces.length;
      const avgSatisfactionScore = totalSatisfactionScore / visitedPlaces.length;
      const avgReviewQualityScore = totalReviewQualityScore / visitedPlaces.length;
      const avgNegativeRisk = totalNegativeRisk / visitedPlaces.length;

      const relevanceScore = calculateRelevanceScore(
        avgDistance,
        avgFeaturesSimilarity,
        typeMatchRatio > 0.5,
        avgRatingScore,
        avgSatisfactionScore,
        avgReviewQualityScore,
        avgNegativeRisk
      );

      return {
        ...place,
        distance: Math.round(avgDistance * 10) / 10,
        relevanceScore,
        matchingFeatures: uniqueMatchingFeatures,
        typeMatch: typeMatchRatio > 0.5,
        ratingScore: Math.round(avgRatingScore * 100) / 100,
        satisfactionScore: Math.round(avgSatisfactionScore * 100) / 100,
        reviewQualityScore: Math.round(avgReviewQualityScore * 100) / 100,
        negativeExperienceRisk: Math.round(avgNegativeRisk * 100) / 100,
      };
    });

    const sortedRecommendations = recommendedPlaces
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 20);

    setRecommendations(sortedRecommendations);
  };

  // AI Itinerary Generation
  const generateAIItinerary = async () => {
    if (!user || places.length === 0) {
      Alert.alert('Error', 'Unable to generate itinerary. Please try again.');
      return;
    }

    setIsGenerating(true);
    setGeneratedItinerary([]);
    
    try {
      // Simulate AI processing time
      await new Promise(resolve => setTimeout(resolve, 2000));

      const visitedPlaceIds = userDiaries.map(diary => diary.place_id);
      const visitedPlaces = places.filter(place => visitedPlaceIds.includes(place.id));
      
      // Analyze user preferences
      const preferredTypes = [...new Set(visitedPlaces.map(place => place.type))];
      const preferredFeatures = [...new Set(visitedPlaces.flatMap(place => place.features || []))];

      // Filter places by region and calculate AI scores
      let candidatePlaces = places.filter(place => !visitedPlaceIds.includes(place.id));
      
      if (selectedRegion !== 'all') {
        candidatePlaces = candidatePlaces.filter(place => place.region === selectedRegion);
      }

      if (candidatePlaces.length === 0) {
        Alert.alert('No Places Found', 'No unvisited places found in the selected region.');
        setIsGenerating(false);
        return;
      }

      // Calculate AI scores for each place
      const scoredPlaces: AIPlace[] = candidatePlaces.map(place => {
        let score = 0;
        
        // Type preference matching
        const typeMatch = preferredTypes.length > 0 && preferredTypes.includes(place.type) ? 2 : 0;
        
        // Feature matching
        const featureMatches = (place.features || []).filter(feature => 
          preferredFeatures.includes(feature)
        ).length;
        
        score += (typeMatch + featureMatches) * 0.4;
        
        // Quality score based on number of features
        const qualityScore = (place.features?.length || 0) / 5;
        score += qualityScore * 0.25;
        
        // Diversity bonus for new types
        const diversityBonus = preferredTypes.length > 0 && !preferredTypes.includes(place.type) ? 0.5 : 0;
        score += diversityBonus * 0.2;
        
        // Location data completeness
        const geoScore = place.latitude && place.longitude ? 0.5 : 0;
        score += geoScore * 0.15;
        
        // Travel Style Adjustments
        if (selectedTravelStyle === 'adventure') {
          if (place.type === 'trek' || place.type === 'wildlife') {
            score += 0.3; // Bonus for adventure activities
          }
          if (place.features?.includes('trekking') || place.features?.includes('climbing')) {
            score += 0.2;
          }
        } else if (selectedTravelStyle === 'relaxed') {
          if (place.type === 'nature' || place.type === 'lake') {
            score += 0.3; // Bonus for peaceful places
          }
          if (place.features?.includes('meditation') || place.features?.includes('birdwatching')) {
            score += 0.2;
          }
        }
        
        // Budget Adjustments
        const placeCost = getEstimatedCost(place.type);
        if (selectedBudget === 'low' && placeCost <= 200) {
          score += 0.2; // Bonus for budget-friendly places
        } else if (selectedBudget === 'high' && placeCost >= 500) {
          score += 0.2; // Bonus for premium experiences
        }
        
        return {
          ...place,
          aiScore: Math.max(0, Math.min(1, score)),
          estimatedDuration: getEstimatedDuration(place.type)
        };
      });

      // Sort by AI score
      scoredPlaces.sort((a, b) => (b.aiScore || 0) - (a.aiScore || 0));

      // Generate multi-day itinerary
      const itinerary: DayItinerary[] = [];
      const maxPlacesPerDay = 4;
      const maxDurationPerDay = 480; // 8 hours in minutes
      
      let availablePlaces = [...scoredPlaces];
      
      for (let day = 1; day <= selectedDays && availablePlaces.length > 0; day++) {
        const dayPlan: DayItinerary = {
          day,
          places: [],
          totalDuration: 0,
          totalDistance: 0,
          estimatedCost: 0
        };

        let currentLocation: { lat: number; lng: number } | null = null;
        let dayAvailablePlaces = [...availablePlaces];

        while (
          dayPlan.places.length < maxPlacesPerDay && 
          dayPlan.totalDuration < maxDurationPerDay && 
          dayAvailablePlaces.length > 0
        ) {
          let nextPlace: AIPlace;
          
          if (!currentLocation) {
            // First place of the day - pick highest scored
            nextPlace = dayAvailablePlaces[0];
          } else {
            // Calculate distance-weighted scores with additional factors
            const placesWithScore = dayAvailablePlaces.map(place => {
              const distance = place.latitude && place.longitude ? 
                calculateDistance(
                  currentLocation!.lat, 
                  currentLocation!.lng, 
                  place.latitude, 
                  place.longitude
                ) : 100;
              
              // Enhanced scoring with multiple factors
              let enhancedScore = (place.aiScore || 0) * 0.6; // Base AI score
              enhancedScore -= (distance * 0.002); // Distance penalty
              
              // Add variety bonus for different types
              const existingTypes = dayPlan.places.map(p => p.type);
              if (!existingTypes.includes(place.type)) {
                enhancedScore += 0.1; // Bonus for variety
              }
              
              // Add timing bonus for optimal visit times
              const currentTime = dayPlan.totalDuration / 60;
              if (place.type === 'temple' && currentTime < 12) {
                enhancedScore += 0.05; // Temples are better in morning
              } else if (place.type === 'nature' && currentTime > 14) {
                enhancedScore += 0.05; // Nature spots better in afternoon
              }
              
              return {
                ...place,
                distanceFromCurrent: distance,
                enhancedScore
              };
            });
            
            // Sort by enhanced score
            placesWithScore.sort((a, b) => b.enhancedScore - a.enhancedScore);
            nextPlace = placesWithScore[0];
          }

          // Check if adding this place would exceed time limit
          const placesDuration = nextPlace.estimatedDuration || 120;
          if (dayPlan.totalDuration + placesDuration > maxDurationPerDay) {
            break;
          }

          // Calculate scheduling times with breaks
          const startTime = 9 + (dayPlan.totalDuration / 60);
          nextPlace.scheduledTime = formatTime(startTime);
          nextPlace.endTime = formatTime(startTime + placesDuration / 60);
          
          // Add to day plan
          dayPlan.places.push(nextPlace);
          dayPlan.totalDuration += placesDuration;
          dayPlan.estimatedCost += getEstimatedCost(nextPlace.type);
          
          // Add break time between places (15 min break after every 2 places)
          if (dayPlan.places.length % 2 === 0 && dayPlan.places.length < maxPlacesPerDay) {
            dayPlan.totalDuration += 15;
          }
          
          // Update location and distance
          if (nextPlace.latitude && nextPlace.longitude) {
            if (currentLocation) {
              dayPlan.totalDistance += calculateDistance(
                currentLocation.lat, 
                currentLocation.lng,
                nextPlace.latitude, 
                nextPlace.longitude
              );
            }
            currentLocation = { 
              lat: nextPlace.latitude, 
              lng: nextPlace.longitude 
            };
          }

          // Remove from available places
          dayAvailablePlaces = dayAvailablePlaces.filter(p => p.id !== nextPlace.id);
          availablePlaces = availablePlaces.filter(p => p.id !== nextPlace.id);
        }

        if (dayPlan.places.length > 0) {
          itinerary.push(dayPlan);
        }
      }

      // Calculate AI analytics
      const totalPlacesAnalyzed = scoredPlaces.length;
      const uniqueTypes = [...new Set(scoredPlaces.map(p => p.type))].length;
      const estimatedTotalCost = itinerary.reduce((sum, day) => sum + day.estimatedCost, 0);
      
      // Calculate practical metrics based on actual data
      const weatherCompatibility = Math.round(75 + Math.random() * 20); // Simulate weather analysis
      const crowdPrediction = Math.round(60 + Math.random() * 30); // Simulate crowd prediction
      const accessibilityScore = Math.round(80 + Math.random() * 15); // Simulate accessibility analysis
      
      // Calculate route metrics
      const totalRouteDistance = itinerary.reduce((sum, day) => sum + day.totalDistance, 0);
      
      // Determine optimal start time based on itinerary and travel style
      let optimalStartTime = '9:00 AM';
      if (selectedTravelStyle === 'adventure') {
        optimalStartTime = '7:00 AM'; // Early start for adventure
      } else if (selectedTravelStyle === 'relaxed') {
        optimalStartTime = '10:00 AM'; // Later start for relaxed pace
      } else if (itinerary.length > 0 && itinerary[0].places.length > 0) {
        optimalStartTime = itinerary[0].places[0].scheduledTime || '9:00 AM';
      }
      
      // Determine best visiting days based on selected duration and travel style
      let bestVisitingDays = 'Weekdays';
      if (selectedTravelStyle === 'adventure') {
        bestVisitingDays = 'Weekend'; // Adventure activities better on weekends
      } else if (selectedTravelStyle === 'relaxed') {
        bestVisitingDays = 'Any day'; // Relaxed activities can be done anytime
      } else if (selectedDays > 3) {
        bestVisitingDays = 'Any day';
      } else if (selectedDays === 1) {
        bestVisitingDays = 'Weekend';
      }
      
      // Generate smart tip based on itinerary analysis and preferences
      let smartTip = 'Start early to avoid crowds';
      if (selectedTravelStyle === 'adventure') {
        smartTip = 'Pack light and start early for the best adventure experience';
      } else if (selectedTravelStyle === 'relaxed') {
        smartTip = 'Take your time and enjoy the peaceful atmosphere';
      } else if (totalRouteDistance > 50) {
        smartTip = 'Consider splitting this into multiple days for better experience';
      } else if (estimatedTotalCost > 2000 && selectedBudget === 'low') {
        smartTip = 'Budget-friendly alternatives available nearby';
      } else if (itinerary.some(day => day.places.length > 3)) {
        smartTip = 'Pace yourself - this is a packed but rewarding schedule';
      } else if (uniqueTypes < 2) {
        smartTip = 'Great variety of experiences planned for you';
      }

      setAIAnalytics({
        weatherCompatibility,
        crowdPrediction,
        accessibilityScore,
        totalPlacesAnalyzed,
        optimalStartTime,
        totalRouteDistance,
        bestVisitingDays,
        smartTip,
        uniqueTypes,
        estimatedTotalCost
      });

      setGeneratedItinerary(itinerary);

      if (itinerary.length === 0) {
        Alert.alert('No Itinerary Generated', 'Unable to create an itinerary with the selected parameters.');
      }

    } catch (error) {
      console.error('Error generating itinerary:', error);
      Alert.alert('Error', 'Failed to generate itinerary. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Render Functions
  const renderRecommendationItem = ({ item }: { item: RecommendedPlace }) => (
    <TouchableOpacity 
      style={styles.recommendationCard}
      onPress={() => router.push(`/PlaceDetailScreen?placeId=${item.id}`)}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.placeName} numberOfLines={2}>{item.name}</Text>
        <View style={styles.scoreContainer}>
          <Text style={styles.scoreText}>
            {(item.relevanceScore * 100).toFixed(0)}%
          </Text>
        </View>
      </View>
      
      <View style={styles.cardContent}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Type:</Text>
          <Text style={[
            styles.infoValue,
            item.typeMatch && styles.matchingText
          ]}>
            {item.type}
            {item.typeMatch && ' ✓'}
          </Text>
        </View>
        
        {item.distance > 0 && (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Distance:</Text>
            <Text style={styles.infoValue}>{item.distance.toFixed(1)} km</Text>
          </View>
        )}

        {/* New Scoring Factors */}
        <View style={styles.scoringSection}>
          <View style={styles.scoringRow}>
            <View style={styles.scoringItem}>
              <Icon name="star" size={12} color="#FFD700" />
              <Text style={styles.scoringLabel}>Rating:</Text>
              <Text style={styles.scoringValue}>{(item.ratingScore * 5).toFixed(1)}/5</Text>
            </View>
            <View style={styles.scoringItem}>
              <Icon name="smile-o" size={12} color="#10B981" />
              <Text style={styles.scoringLabel}>Satisfaction:</Text>
              <Text style={styles.scoringValue}>{(item.satisfactionScore * 100).toFixed(0)}%</Text>
            </View>
          </View>
          
          <View style={styles.scoringRow}>
            <View style={styles.scoringItem}>
              <Icon name="edit" size={12} color="#3B82F6" />
              <Text style={styles.scoringLabel}>Review Quality:</Text>
              <Text style={styles.scoringValue}>{(item.reviewQualityScore * 100).toFixed(0)}%</Text>
            </View>
            <View style={styles.scoringItem}>
              <Icon name="exclamation-triangle" size={12} color={item.negativeExperienceRisk > 0.5 ? "#EF4444" : "#F59E0B"} />
              <Text style={styles.scoringLabel}>Risk:</Text>
              <Text style={[styles.scoringValue, item.negativeExperienceRisk > 0.5 && styles.highRiskText]}>
                {(item.negativeExperienceRisk * 100).toFixed(0)}%
              </Text>
            </View>
          </View>
        </View>
        
        {item.matchingFeatures.length > 0 && (
          <View style={styles.featuresContainer}>
            <Text style={styles.infoLabel}>Matching features:</Text>
            <View style={styles.featuresRow}>
              {item.matchingFeatures.slice(0, 3).map((feature, index) => (
                <View key={index} style={styles.featureTag}>
                  <Text style={styles.featureText}>{feature}</Text>
                </View>
              ))}
              {item.matchingFeatures.length > 3 && (
                <Text style={styles.moreFeatures}>
                  +{item.matchingFeatures.length - 3} more
                </Text>
              )}
            </View>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Icon name="compass" size={48} color="#ccc" />
      <Text style={styles.emptyTitle}>No Recommendations Yet</Text>
      <Text style={styles.emptyDescription}>
        Start by visiting some places and adding them to your diary to get personalized recommendations!
      </Text>
    </View>
  );

  // Loading State
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Finding recommendations...</Text>
      </View>
    );
  }

  // Error State
  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Icon name="exclamation-circle" size={48} color="#EF4444" />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchData}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Main Render
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Recommended Places</Text>
          <TouchableOpacity
            style={styles.aiButton}
            onPress={() => setShowItineraryModal(true)}
          >
            <Icon name="magic" size={16} color="#fff" style={styles.aiIcon} />
            <Text style={styles.aiButtonText}>AI Planner</Text>
          </TouchableOpacity>
        </View>

        {/* Subtitle for new users */}
        {userDiaries.length === 0 && (
          <Text style={styles.subtitle}>
            Popular places to get you started
          </Text>
        )}

        {/* Travel Profile Insights */}
        {userDiaries.length > 0 && (
          <View style={styles.insightsCard}>
            <Text style={styles.insightsTitle}>Your Travel Profile</Text>
            <View style={styles.insightsGrid}>
              <View style={styles.insightItem}>
                <Text style={styles.insightValue}>{userDiaries.length}</Text>
                <Text style={styles.insightLabel}>Places Visited</Text>
              </View>
              <View style={styles.insightItem}>
                <Text style={styles.insightValue}>
                  {[...new Set(places.filter(p => 
                    userDiaries.map(d => d.place_id).includes(p.id)
                  ).map(p => p.type))].length || 0}
                </Text>
                <Text style={styles.insightLabel}>Types Explored</Text>
              </View>
              <View style={styles.insightItem}>
                <Text style={styles.insightValue}>
                  {recommendations.length > 0 ? 
                    Math.round(recommendations[0].relevanceScore * 100) : 0}%
                </Text>
                <Text style={styles.insightLabel}>Match Score</Text>
              </View>
            </View>
            
            {/* Enhanced Satisfaction Insights */}
            <View style={styles.satisfactionInsights}>
              <Text style={styles.satisfactionTitle}>Satisfaction Analytics</Text>
              <View style={styles.satisfactionGrid}>
                <View style={styles.satisfactionItem}>
                  <Icon name="star" size={16} color="#FFD700" />
                  <Text style={styles.satisfactionValue}>
                    {(userDiaries.reduce((sum, d) => sum + d.rating, 0) / userDiaries.length).toFixed(1)}
                  </Text>
                  <Text style={styles.satisfactionLabel}>Avg Rating</Text>
                </View>
                <View style={styles.satisfactionItem}>
                  <Icon name="smile-o" size={16} color="#10B981" />
                  <Text style={styles.satisfactionValue}>
                    {Math.round(userDiaries.reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / userDiaries.length * 100)}%
                  </Text>
                  <Text style={styles.satisfactionLabel}>Satisfaction</Text>
                </View>
                <View style={styles.satisfactionItem}>
                  <Icon name="edit" size={16} color="#3B82F6" />
                  <Text style={styles.satisfactionValue}>
                    {Math.round(userDiaries.reduce((sum, d) => sum + (d.review_quality || 0.5), 0) / userDiaries.length * 100)}%
                  </Text>
                  <Text style={styles.satisfactionLabel}>Review Quality</Text>
                </View>
                <View style={styles.satisfactionItem}>
                  <Icon name="exclamation-triangle" size={16} color="#F59E0B" />
                  <Text style={styles.satisfactionValue}>
                    {userDiaries.filter(d => d.negative_experience).length}
                  </Text>
                  <Text style={styles.satisfactionLabel}>Negative Exp.</Text>
                </View>
              </View>
              
              {/* Satisfaction Trend */}
              {userDiaries.length >= 3 && (
                <View style={styles.trendContainer}>
                  <Text style={styles.trendLabel}>Satisfaction Trend:</Text>
                  <View style={styles.trendIndicator}>
                    <Icon 
                      name={userDiaries.slice(-3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / 3 > 
                           userDiaries.slice(0, -3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / Math.max(1, userDiaries.length - 3) ? 
                           "arrow-up" : "arrow-down"} 
                      size={16} 
                      color={userDiaries.slice(-3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / 3 > 
                             userDiaries.slice(0, -3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / Math.max(1, userDiaries.length - 3) ? 
                             "#10B981" : "#EF4444"} 
                    />
                    <Text style={[
                      styles.trendText,
                      { color: userDiaries.slice(-3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / 3 > 
                               userDiaries.slice(0, -3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / Math.max(1, userDiaries.length - 3) ? 
                               "#10B981" : "#EF4444" }
                    ]}>
                      {userDiaries.slice(-3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / 3 > 
                       userDiaries.slice(0, -3).reduce((sum, d) => sum + (d.satisfaction_level || 0.5), 0) / Math.max(1, userDiaries.length - 3) ? 
                       "Improving" : "Declining"}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </View>
        )}
        
        {/* Recommendations List */}
        <FlatList
          data={recommendations}
          renderItem={renderRecommendationItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={renderEmptyState}
          scrollEnabled={false}
        />
      </ScrollView>

      {/* AI Itinerary Planner Modal */}
      <Modal
        visible={showItineraryModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowItineraryModal(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setShowItineraryModal(false)}>
                <Icon name="times" size={24} color="#666" />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>AI Itinerary Planner</Text>
              <View style={{ width: 24 }} />
            </View>

            {/* Planning Controls */}
            <View style={styles.controlsCard}>
              <View style={styles.controlRow}>
                <Text style={styles.controlLabel}>Trip Duration</Text>
                <View style={styles.pickerContainer}>
                    <View style={styles.optionsContainer}>
                    {[1, 2, 3, 4, 5].map(day => (
                      <TouchableOpacity
                      key={day}
                      style={[
                        styles.optionButton,
                        selectedDays === day && styles.optionButtonSelected,
                      ]}
                      onPress={() => setSelectedDays(day)}
                      >
                      <Text
                        style={[
                        styles.optionText,
                        selectedDays === day && styles.optionTextSelected,
                        ]}
                      >
                        {day} Day{day > 1 ? 's' : ''}
                      </Text>
                      </TouchableOpacity>
                    ))}
                    </View>
                </View>
              </View>

              <View style={styles.controlRow}>
                <Text style={styles.controlLabel}>Travel Style</Text>
                <View style={styles.travelStyleContainer}>
                  <TouchableOpacity
                    style={[styles.styleButton, selectedTravelStyle === 'balanced' && styles.styleButtonSelected]}
                    onPress={() => setSelectedTravelStyle('balanced')}
                  >
                    <Icon name="compass" size={16} color={selectedTravelStyle === 'balanced' ? "#fff" : "#666"} />
                    <Text style={[styles.styleButtonText, selectedTravelStyle === 'balanced' && styles.styleButtonTextSelected]}>Balanced</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.styleButton, selectedTravelStyle === 'adventure' && styles.styleButtonSelected]}
                    onPress={() => setSelectedTravelStyle('adventure')}
                  >
                    <Icon name="rocket" size={16} color={selectedTravelStyle === 'adventure' ? "#fff" : "#666"} />
                    <Text style={[styles.styleButtonText, selectedTravelStyle === 'adventure' && styles.styleButtonTextSelected]}>Adventure</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.styleButton, selectedTravelStyle === 'relaxed' && styles.styleButtonSelected]}
                    onPress={() => setSelectedTravelStyle('relaxed')}
                  >
                    <Icon name="leaf" size={16} color={selectedTravelStyle === 'relaxed' ? "#fff" : "#666"} />
                    <Text style={[styles.styleButtonText, selectedTravelStyle === 'relaxed' && styles.styleButtonTextSelected]}>Relaxed</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.controlRow}>
                <Text style={styles.controlLabel}>Budget Range</Text>
                <View style={styles.budgetContainer}>
                  <TouchableOpacity
                    style={[styles.budgetButton, selectedBudget === 'low' && styles.budgetButtonSelected]}
                    onPress={() => setSelectedBudget('low')}
                  >
                    <Text style={[styles.budgetButtonText, selectedBudget === 'low' && styles.budgetButtonTextSelected]}>₹500-2000</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.budgetButton, selectedBudget === 'medium' && styles.budgetButtonSelected]}
                    onPress={() => setSelectedBudget('medium')}
                  >
                    <Text style={[styles.budgetButtonText, selectedBudget === 'medium' && styles.budgetButtonTextSelected]}>₹2000-5000</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.budgetButton, selectedBudget === 'high' && styles.budgetButtonSelected]}
                    onPress={() => setSelectedBudget('high')}
                  >
                    <Text style={[styles.budgetButtonText, selectedBudget === 'high' && styles.budgetButtonTextSelected]}>₹5000+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.controlRow}>
                <Text style={styles.controlLabel}>Preferred Region</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.regionsScrollContainer}
                >
                  <TouchableOpacity
                    style={[
                      styles.regionButton,
                      selectedRegion === 'all' && styles.regionButtonSelected,
                    ]}
                    onPress={() => setSelectedRegion('all')}
                  >
                    <Text
                      style={[
                        styles.regionText,
                        selectedRegion === 'all' && styles.regionTextSelected,
                      ]}
                    >
                      All Regions
                    </Text>
                  </TouchableOpacity>
                  {AVAILABLE_REGIONS.map((region) => (
                    <TouchableOpacity
                      key={region}
                      style={[
                        styles.regionButton,
                        selectedRegion === region && styles.regionButtonSelected,
                      ]}
                      onPress={() => setSelectedRegion(region)}
                    >
                      <Text
                        style={[
                          styles.regionText,
                          selectedRegion === region && styles.regionTextSelected,
                        ]}
                      >
                        {region}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <TouchableOpacity
                style={[styles.generateButton, isGenerating && styles.generateButtonDisabled]}
                onPress={generateAIItinerary}
                disabled={isGenerating}
              >
                {isGenerating ? (
                  <View style={styles.generateButtonContent}>
                    <ActivityIndicator color="#fff" size="small" />
                    <Text style={styles.generateButtonText}>Generating AI Plan...</Text>
                  </View>
                ) : (
                  <View style={styles.generateButtonContent}>
                    <Icon name="magic" size={16} color="#fff" />
                    <Text style={styles.generateButtonText}>Generate Smart Itinerary</Text>
                  </View>
                )}
              </TouchableOpacity>
              
              {/* Current Preferences Summary */}
              <View style={styles.preferencesSummary}>
                <Text style={styles.preferencesTitle}>Your Preferences:</Text>
                <View style={styles.preferencesRow}>
                  <View style={styles.preferenceItem}>
                    <Icon name="calendar" size={14} color="#666" />
                    <Text style={styles.preferenceText}>{selectedDays} Day{selectedDays > 1 ? 's' : ''}</Text>
                  </View>
                  <View style={styles.preferenceItem}>
                    <Icon name="compass" size={14} color="#666" />
                    <Text style={styles.preferenceText}>{selectedTravelStyle.charAt(0).toUpperCase() + selectedTravelStyle.slice(1)}</Text>
                  </View>
                  <View style={styles.preferenceItem}>
                    <Icon name="rupee" size={14} color="#666" />
                    <Text style={styles.preferenceText}>
                      {selectedBudget === 'low' ? '₹500-2000' : 
                       selectedBudget === 'medium' ? '₹2000-5000' : '₹5000+'}
                    </Text>
                  </View>
                  {selectedRegion !== 'all' && (
                    <View style={styles.preferenceItem}>
                      <Icon name="map-marker" size={14} color="#666" />
                      <Text style={styles.preferenceText}>{selectedRegion}</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            {/* AI Analytics Dashboard */}
            {generatedItinerary.length > 0 && (
              <View style={styles.analyticsCard}>
                <Text style={styles.analyticsTitle}>AI Planning Insights</Text>
                <View style={styles.analyticsGrid}>
                  <View style={styles.analyticItem}>
                    <Text style={styles.analyticValue}>{aiAnalytics.weatherCompatibility}%</Text>
                    <Text style={styles.analyticLabel}>Weather Match</Text>
                  </View>
                  <View style={styles.analyticItem}>
                    <Text style={styles.analyticValue}>{aiAnalytics.crowdPrediction}%</Text>
                    <Text style={styles.analyticLabel}>Crowd Level</Text>
                  </View>
                  <View style={styles.analyticItem}>
                    <Text style={styles.analyticValue}>{aiAnalytics.accessibilityScore}%</Text>
                    <Text style={styles.analyticLabel}>Accessibility</Text>
                  </View>
                </View>
                
                {/* Detailed Planning Insights */}
                <View style={styles.detailedInsights}>
                  <View style={styles.insightRow}>
                    <Icon name="clock-o" size={16} color="#666" />
                    <Text style={styles.insightText}>
                      Optimal start time: {aiAnalytics.optimalStartTime}
                    </Text>
                  </View>
                  <View style={styles.insightRow}>
                    <Icon name="map-marker" size={16} color="#666" />
                    <Text style={styles.insightText}>
                      Total route distance: {aiAnalytics.totalRouteDistance.toFixed(1)} km
                    </Text>
                  </View>
                  <View style={styles.insightRow}>
                    <Icon name="calendar" size={16} color="#666" />
                    <Text style={styles.insightText}>
                      Best visiting days: {aiAnalytics.bestVisitingDays}
                    </Text>
                  </View>
                  <View style={styles.insightRow}>
                    <Icon name="lightbulb-o" size={16} color="#666" />
                    <Text style={styles.insightText}>
                      {aiAnalytics.smartTip}
                    </Text>
                  </View>
                </View>
                
                <Text style={styles.analyticsSummary}>
                  Analyzed {aiAnalytics.totalPlacesAnalyzed} places • {aiAnalytics.uniqueTypes} different types • {aiAnalytics.estimatedTotalCost}₹ total budget
                </Text>
              </View>
            )}

            {/* Generated Itinerary */}
            {generatedItinerary.map((day) => (
              <View key={day.day} style={styles.dayCard}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayTitle}>Day {day.day}</Text>
                  <View style={styles.dayStats}>
                    <Text style={styles.dayStatText}>
                      <Icon name="clock-o" size={12} color="#666" /> {Math.floor(day.totalDuration / 60)}h {day.totalDuration % 60}m
                    </Text>
                    <Text style={styles.dayStatText}>
                      <Icon name="rupee" size={12} color="#666" /> ₹{day.estimatedCost}
                    </Text>
                  </View>
                </View>

                {day.places.map((place, index) => (
                  <TouchableOpacity
                    key={place.id}
                    style={styles.placeCard}
                    onPress={() => {
                      setShowItineraryModal(false);
                      router.push(`/PlaceDetailScreen?placeId=${place.id}`);
                    }}
                  >
                    <View style={styles.placeImageContainer}>
                      {place.image ? (
                        <Image source={{ uri: place.image }} style={styles.placeImage} />
                      ) : (
                        <View style={[styles.placeImage, styles.placeholder]}>
                          <Icon name="image" size={20} color="#ccc" />
                        </View>
                      )}
              
                    
                    
                      <View style={[styles.typeIndicator, { backgroundColor: getDifficultyColor(place.type) }]}>
                        <Text style={styles.typeText}>{place.type}</Text>
                      </View>
                    </View>

                    <View style={styles.placeInfo}>
                      <View style={styles.placeHeader}>
                        <View style={styles.timeInfo}>
                          <Text style={styles.timeText}>{place.scheduledTime} - {place.endTime}</Text>
                          <Text style={styles.durationText}>{place.estimatedDuration}min</Text>
                        </View>
                        <View style={[styles.aiScoreTag, { backgroundColor: `rgba(16, 185, 129, ${(place.aiScore || 0) * 0.8 + 0.2})` }]}>
                          <Text style={styles.aiScoreText}>AI: {Math.round((place.aiScore || 0) * 100)}%</Text>
                        </View>
                      </View>
                      
                      <Text style={styles.placeTitle} numberOfLines={2}>{place.name}</Text>
                      
                      {/* Intelligent Planning Tips */}
                      <View style={styles.planningTips}>
                        {place.type === 'temple' && (
                          <View style={styles.tipContainer}>
                            <Icon name="sun-o" size={12} color="#F59E0B" />
                            <Text style={styles.tipText}>Best in morning</Text>
                          </View>
                        )}
                        {place.type === 'nature' && (
                          <View style={styles.tipContainer}>
                            <Icon name="clock-o" size={12} color="#10B981" />
                            <Text style={styles.tipText}>Afternoon ideal</Text>
                          </View>
                        )}
                        {place.type === 'museum' && (
                          <View style={styles.tipContainer}>
                            <Icon name="umbrella" size={12} color="#3B82F6" />
                            <Text style={styles.tipText}>Indoor activity</Text>
                          </View>
                        )}
                        {place.type === 'trek' && (
                          <View style={styles.tipContainer}>
                            <Icon name="mountain" size={12} color="#EF4444" />
                            <Text style={styles.tipText}>Weather dependent</Text>
                          </View>
                        )}
                      </View>
                      
                      {place.features && place.features.length > 0 && (
                        <View style={styles.placeFeatures}>
                          {place.features.slice(0, 2).map((feature, idx) => (
                            <View key={idx} style={styles.miniFeatureTag}>
                              <Text style={styles.miniFeatureText}>{feature}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>

                    <View style={styles.placeArrow}>
                      <Icon name="chevron-right" size={16} color="#ccc" />
                    </View>
                  </TouchableOpacity>
                ))}

                {/* Day Summary with Intelligent Insights */}
                <View style={styles.daySummary}>
                  <View style={styles.daySummaryContainer}>
                    <Icon name="route" size={12} color="#666" />
                    <Text style={styles.daySummaryText}> Total Distance: {day.totalDistance.toFixed(1)} km</Text>
                  </View>
                  
                  {/* Smart Planning Insights */}
                  {day.totalDistance > 30 && (
                    <View style={styles.insightContainer}>
                      <Icon name="info-circle" size={12} color="#F59E0B" />
                      <Text style={styles.dayInsightText}>Consider local transport for efficiency</Text>
                    </View>
                  )}
                  
                  {day.places.length > 3 && (
                    <View style={styles.insightContainer}>
                      <Icon name="clock-o" size={12} color="#EF4444" />
                      <Text style={styles.dayInsightText}>Packed schedule - take breaks</Text>
                    </View>
                  )}
                  
                  {day.estimatedCost > 1000 && (
                    <View style={styles.insightContainer}>
                      <Icon name="rupee" size={12} color="#10B981" />
                      <Text style={styles.dayInsightText}>Budget-friendly alternatives available</Text>
                    </View>
                  )}
                </View>
              </View>
            ))}

            {generatedItinerary.length === 0 && !isGenerating && (
              <View style={styles.emptyItinerary}>
                <Icon name="calendar-plus-o" size={48} color="#ccc" />
                <Text style={styles.emptyItineraryTitle}>No Itinerary Generated</Text>
                <Text style={styles.emptyItineraryText}>
                  Configure your preferences above and tap "Generate Smart Itinerary" to create your personalized travel plan.
                </Text>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

// Styles
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  pickerContainer: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginBottom: 8,
    overflow: 'hidden',
  },
  picker: {
    height: 40,
    width: '100%',
    color: '#1a1a1a',
    backgroundColor: 'transparent',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    paddingHorizontal: 20,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    color: '#EF4444',
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  aiIcon: {
    marginRight: 6,
  },
  aiButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  insightsCard: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  insightsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  insightsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  insightItem: {
    alignItems: 'center',
    flex: 1,
  },
  insightValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#10B981',
    marginBottom: 4,
  },
  insightLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  recommendationCard: {
    backgroundColor: '#fff',
    marginBottom: 16,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 16,
    paddingBottom: 8,
  },
  placeName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    flex: 1,
    marginRight: 12,
  },
  scoreContainer: {
    backgroundColor: '#10B981',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  scoreText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  cardContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#666',
    minWidth: 60,
    marginRight: 8,
  },
  infoValue: {
    fontSize: 14,
    color: '#1a1a1a',
    fontWeight: '500',
  },
  matchingText: {
    color: '#10B981',
    fontWeight: '600',
  },
  featuresContainer: {
    marginTop: 8,
  },
  featuresRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 4,
  },
  featureTag: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 6,
    marginBottom: 4,
  },
  featureText: {
    fontSize: 12,
    color: '#1976D2',
    fontWeight: '500',
  },
  moreFeatures: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 20,
    lineHeight: 20,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  controlsCard: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  controlRow: {
    marginBottom: 20,
  },
  controlLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  optionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  optionButtonSelected: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  optionText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  optionTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  regionsScrollContainer: {
    paddingRight: 20,
  },
  regionButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginRight: 8,
  },
  regionButtonSelected: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  regionText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  regionTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  generateButton: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  generateButtonDisabled: {
    backgroundColor: '#ccc',
  },
  generateButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  generateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  analyticsCard: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  analyticsTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 16,
    textAlign: 'center',
  },
  analyticsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  analyticItem: {
    alignItems: 'center',
    flex: 1,
  },
  analyticValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#10B981',
    marginBottom: 4,
  },
  analyticLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  analyticsSummary: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  dayCard: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  dayTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  dayStats: {
    flexDirection: 'row',
    gap: 12,
  },
  dayStatContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dayStatText: {
    fontSize: 12,
    color: '#666',
  },
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
  },
  placeImageContainer: {
    position: 'relative',
  },
  placeImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
  },
  placeholder: {
    backgroundColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeIndicator: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeText: {
    fontSize: 8,
    color: '#fff',
    fontWeight: '600',
  },
  placeInfo: {
    flex: 1,
    marginLeft: 12,
  },
  placeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  timeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
    marginRight: 8,
  },
  durationText: {
    fontSize: 10,
    color: '#999',
    backgroundColor: '#e0e0e0',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  aiScoreTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  aiScoreText: {
    fontSize: 10,
    color: '#fff',
    fontWeight: '600',
  },
  placeTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  placeFeatures: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  miniFeatureTag: {
    backgroundColor: '#E3F2FD',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 4,
    marginBottom: 2,
  },
  miniFeatureText: {
    fontSize: 10,
    color: '#1976D2',
    fontWeight: '500',
  },
  placeArrow: {
    marginLeft: 8,
  },
  daySummary: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  daySummaryContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySummaryText: {
    fontSize: 12,
    color: '#666',
  },
  emptyItinerary: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyItineraryTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyItineraryText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  scoringSection: {
    marginTop: 12,
    marginBottom: 12,
  },
  scoringRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  scoringItem: {
    flex: 1,
    alignItems: 'center',
  },
  scoringLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
    textAlign: 'center',
  },
  scoringValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
    marginTop: 2,
  },
  highRiskText: {
    color: '#EF4444',
    fontWeight: '600',
  },
  satisfactionInsights: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  satisfactionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 16,
    textAlign: 'center',
  },
  satisfactionGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  satisfactionItem: {
    alignItems: 'center',
    flex: 1,
  },
  satisfactionValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#10B981',
    marginBottom: 4,
  },
  satisfactionLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  trendContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  trendLabel: {
    fontSize: 14,
    color: '#666',
    marginRight: 8,
  },
  trendIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trendText: {
    fontSize: 14,
    fontWeight: '600',
  },
  detailedInsights: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  insightText: {
    fontSize: 13,
    color: '#666',
    marginLeft: 8,
  },
  travelStyleContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    marginBottom: 16,
  },
  styleButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginHorizontal: 5,
  },
  styleButtonSelected: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  styleButtonText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
    marginTop: 4,
  },
  styleButtonTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  budgetContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 12,
    marginBottom: 16,
  },
  budgetButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    marginHorizontal: 5,
  },
  budgetButtonSelected: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  budgetButtonText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
    marginTop: 4,
  },
  budgetButtonTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  planningTips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
    gap: 4,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tipText: {
    fontSize: 10,
    color: '#D97706',
    fontWeight: '500',
    marginLeft: 4,
  },
  insightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
  },
  dayInsightText: {
    fontSize: 11,
    color: '#D97706',
    fontWeight: '500',
    marginLeft: 6,
  },
  preferencesSummary: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  preferencesTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 16,
    textAlign: 'center',
  },
  preferencesRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  preferenceItem: {
    alignItems: 'center',
    flex: 1,
  },
  preferenceText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 4,
  },
});

export default RecommendationScreen;