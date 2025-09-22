import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://crxhhrenvsoczxrtydxo.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNyeGhocmVudnNvY3p4cnR5ZHhvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTEzODYwMzcsImV4cCI6MjA2Njk2MjAzN30.3Rl-3zYqtzbj0Xn_bp7zjnVsVovzvJYDqV6Wfu-49Gw';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
