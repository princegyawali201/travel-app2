-- Update diary table to support enhanced rating and review system
-- This script adds new columns for advanced recommendation analytics

-- Add new columns to diary table
ALTER TABLE diary 
ADD COLUMN IF NOT EXISTS rating INTEGER CHECK (rating >= 1 AND rating <= 5),
ADD COLUMN IF NOT EXISTS review_quality DECIMAL(3,2) DEFAULT 0.5,
ADD COLUMN IF NOT EXISTS satisfaction_level DECIMAL(3,2) DEFAULT 0.5,
ADD COLUMN IF NOT EXISTS negative_experience BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS negative_factors TEXT[] DEFAULT '{}';

-- Update existing diary entries with default values
UPDATE diary 
SET 
  rating = COALESCE(rating, 3),
  review_quality = CASE 
    WHEN LENGTH(COALESCE(notes, '')) > 50 THEN 0.8
    WHEN LENGTH(COALESCE(notes, '')) > 20 THEN 0.6
    ELSE 0.4
  END,
  satisfaction_level = CASE 
    WHEN COALESCE(rating, 3) >= 4 THEN 0.8
    WHEN COALESCE(rating, 3) >= 3 THEN 0.6
    ELSE 0.4
  END,
  negative_experience = COALESCE(rating, 3) <= 2,
  negative_factors = CASE 
    WHEN COALESCE(rating, 3) <= 2 THEN ARRAY['low_rating']
    ELSE ARRAY[]::TEXT[]
  END;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_diary_rating ON diary(rating);
CREATE INDEX IF NOT EXISTS idx_diary_satisfaction ON diary(satisfaction_level);
CREATE INDEX IF NOT EXISTS idx_diary_negative ON diary(negative_experience);
CREATE INDEX IF NOT EXISTS idx_diary_user_rating ON diary(user_id, rating);

-- Create a view for user satisfaction analytics
CREATE OR REPLACE VIEW user_satisfaction_analytics AS
SELECT 
  user_id,
  COUNT(*) as total_visits,
  AVG(rating) as average_rating,
  AVG(satisfaction_level) as average_satisfaction,
  AVG(review_quality) as average_review_quality,
  COUNT(CASE WHEN negative_experience THEN 1 END) as negative_experiences,
  COUNT(CASE WHEN rating >= 4 THEN 1 END) as positive_experiences,
  COUNT(CASE WHEN rating <= 2 THEN 1 END) as poor_experiences,
  array_agg(DISTINCT unnest(negative_factors)) as common_negative_factors
FROM diary 
GROUP BY user_id;

-- Create a function to calculate review quality score
CREATE OR REPLACE FUNCTION calculate_review_quality(review_text TEXT)
RETURNS DECIMAL(3,2) AS $$
DECLARE
  word_count INTEGER;
  has_emojis BOOLEAN;
  quality_score DECIMAL(3,2);
BEGIN
  IF review_text IS NULL OR LENGTH(TRIM(review_text)) = 0 THEN
    RETURN 0.0;
  END IF;
  
  -- Count words
  word_count := array_length(regexp_split_to_array(TRIM(review_text), '\s+'), 1);
  
  -- Check for emojis (basic check)
  has_emojis := review_text ~ '[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]';
  
  -- Calculate base score
  quality_score := LEAST(1.0, word_count::DECIMAL / 20.0);
  
  -- Add bonuses
  IF has_emojis THEN
    quality_score := quality_score + 0.1;
  END IF;
  
  IF word_count > 50 THEN
    quality_score := quality_score + 0.1;
  END IF;
  
  RETURN LEAST(1.0, quality_score);
END;
$$ LANGUAGE plpgsql;

-- Create a function to detect negative experiences
CREATE OR REPLACE FUNCTION detect_negative_experience(rating_val INTEGER, review_text TEXT)
RETURNS TABLE(is_negative BOOLEAN, factors TEXT[]) AS $$
DECLARE
  negative_keywords TEXT[] := ARRAY['bad', 'terrible', 'awful', 'horrible', 'disappointing', 'waste', 'poor', 'dirty', 'crowded', 'expensive', 'rude', 'slow', 'broken', 'closed', 'overrated', 'boring', 'difficult', 'dangerous', 'noisy', 'hot', 'cold'];
  detected_factors TEXT[] := '{}';
  keyword TEXT;
  is_negative BOOLEAN := FALSE;
BEGIN
  -- Check rating
  IF rating_val <= 2 THEN
    is_negative := TRUE;
    detected_factors := detected_factors || 'low_rating';
  END IF;
  
  -- Check review text for negative keywords
  IF review_text IS NOT NULL THEN
    FOREACH keyword IN ARRAY negative_keywords
    LOOP
      IF LOWER(review_text) LIKE '%' || keyword || '%' THEN
        detected_factors := detected_factors || keyword;
        is_negative := TRUE;
      END IF;
    END LOOP;
  END IF;
  
  RETURN QUERY SELECT is_negative, detected_factors;
END;
$$ LANGUAGE plpgsql;

-- Create a function to calculate satisfaction level
CREATE OR REPLACE FUNCTION calculate_satisfaction_level(rating_val INTEGER, review_quality_val DECIMAL(3,2))
RETURNS DECIMAL(3,2) AS $$
BEGIN
  RETURN (rating_val::DECIMAL / 5.0 * 0.7) + (review_quality_val * 0.3);
END;
$$ LANGUAGE plpgsql;

-- Update existing diary entries with calculated values
UPDATE diary 
SET 
  review_quality = calculate_review_quality(notes),
  satisfaction_level = calculate_satisfaction_level(COALESCE(rating, 3), calculate_review_quality(notes)),
  negative_experience = (detect_negative_experience(COALESCE(rating, 3), notes)).is_negative,
  negative_factors = (detect_negative_experience(COALESCE(rating, 3), notes)).factors;

-- Create a trigger to automatically update review quality and satisfaction when diary entries are modified
CREATE OR REPLACE FUNCTION update_diary_analytics()
RETURNS TRIGGER AS $$
BEGIN
  NEW.review_quality := calculate_review_quality(NEW.notes);
  NEW.satisfaction_level := calculate_satisfaction_level(COALESCE(NEW.rating, 3), NEW.review_quality);
  
  DECLARE
    negative_result RECORD;
  BEGIN
    SELECT * FROM detect_negative_experience(COALESCE(NEW.rating, 3), NEW.notes) INTO negative_result;
    NEW.negative_experience := negative_result.is_negative;
    NEW.negative_factors := negative_result.factors;
  END;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_update_diary_analytics ON diary;
CREATE TRIGGER trigger_update_diary_analytics
  BEFORE INSERT OR UPDATE ON diary
  FOR EACH ROW
  EXECUTE FUNCTION update_diary_analytics();

-- Insert sample enhanced diary entries for demonstration
INSERT INTO diary (user_id, place_id, rating, notes, review_quality, satisfaction_level, negative_experience, negative_factors) VALUES
-- Replace 'your-user-id-here' with actual user ID from your auth.users table
('your-user-id-here', (SELECT id FROM places WHERE name = 'Pashupatinath Temple' LIMIT 1), 5, 'Amazing spiritual experience! The temple complex is beautiful and the atmosphere is very peaceful. Loved the evening aarti ceremony. Highly recommend visiting during sunset.', 0.9, 0.87, FALSE, '{}'),
('your-user-id-here', (SELECT id FROM places WHERE name = 'Boudhanath Stupa' LIMIT 1), 4, 'Beautiful stupa with great energy. The prayer wheels and colorful flags create a wonderful atmosphere. Good for meditation and photography.', 0.8, 0.76, FALSE, '{}'),
('your-user-id-here', (SELECT id FROM places WHERE name = 'Swayambhunath' LIMIT 1), 3, 'Nice view of Kathmandu valley. The climb up the stairs was a bit tiring but worth it. Some areas were crowded with tourists.', 0.7, 0.61, FALSE, '{}'),
('your-user-id-here', (SELECT id FROM places WHERE name = 'Durbar Square' LIMIT 1), 2, 'Disappointing experience. Many buildings were damaged in the earthquake and still under reconstruction. Very crowded and noisy. Not worth the entrance fee.', 0.6, 0.42, TRUE, ARRAY['low_rating', 'disappointing', 'crowded', 'noisy']),
('your-user-id-here', (SELECT id FROM places WHERE name = 'Garden of Dreams' LIMIT 1), 4, 'Peaceful oasis in the middle of busy Kathmandu. Beautiful gardens, nice cafe, and a great place to relax. Perfect for afternoon tea.', 0.8, 0.76, FALSE, '{}');

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE ON diary TO authenticated;
GRANT SELECT ON user_satisfaction_analytics TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_review_quality(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION detect_negative_experience(INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_satisfaction_level(INTEGER, DECIMAL) TO authenticated;

-- Display the updated structure
SELECT 
  column_name, 
  data_type, 
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name = 'diary' 
ORDER BY ordinal_position;
