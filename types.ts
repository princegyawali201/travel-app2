export interface Place {
  id: string;  // UUID string
  name: string;
  description: string;
  review: string | null;
  type: string;
  region: string;
  latitude?: number;
  longitude?: number;
  features: string[];  // array of strings for features
  image?: string;
  itineraries?: string[];
}

export interface Review {
  placeId: string;
  placeName: string;
  description: string;
  rating: number;
  review: string;
  date: string;
}
// src/types.ts (or wherever your types are)

export interface Souvenir {
  id: string;      // or number, depending on your DB
  place_id?: string; // optional, if you have place relation
  name: string;
  description: string;
  price: number;
  image: string;
}
