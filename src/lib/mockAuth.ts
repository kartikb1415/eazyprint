import { UserProfile, UserRole } from './types';

const STORAGE_SESSION_KEY = 'eazyprint_demo_session';
const STORAGE_PROFILES_KEY = 'eazyprint_demo_profiles';

const DEFAULT_PROFILES: Record<string, UserProfile> = {
  '+919876543210': {
    id: 'demo-customer-uuid',
    phone: '+919876543210',
    full_name: 'Rahul Sharma',
    email: 'rahul.prints@example.com',
    role: 'customer',
    avatar_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
    created_at: new Date().toISOString(),
  },
  '+919123456789': {
    id: 'demo-shopkeeper-uuid',
    phone: '+919123456789',
    full_name: 'Suresh Xerox & Prints',
    email: 'sureshprints@example.com',
    role: 'shop_owner',
    shop_name: 'Sai Balaji Xerox & Digital Color Lab',
    avatar_url: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=150&q=80',
    created_at: new Date().toISOString(),
  },
};

export class MockAuthService {
  private static getStoredProfiles(): Record<string, UserProfile> {
    if (typeof window === 'undefined') return DEFAULT_PROFILES;
    try {
      const data = localStorage.getItem(STORAGE_PROFILES_KEY);
      return data ? { ...DEFAULT_PROFILES, ...JSON.parse(data) } : DEFAULT_PROFILES;
    } catch {
      return DEFAULT_PROFILES;
    }
  }

  private static saveStoredProfiles(profiles: Record<string, UserProfile>) {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
    } catch (e) {
      console.error('Failed to save mock profiles:', e);
    }
  }

  static async sendOtp(phone: string): Promise<{ success: boolean; testOtp: string; message: string }> {
    await new Promise((r) => setTimeout(r, 650));
    // Test OTP is fixed to '123456' for predictable MVP testing, or can be entered directly
    return {
      success: true,
      testOtp: '123456',
      message: `OTP sent to ${phone}. For demo testing, use code: 123456`,
    };
  }

  static async verifyOtp(phone: string, token: string): Promise<{ profile: UserProfile | null; userId: string; isNewUser: boolean }> {
    await new Promise((r) => setTimeout(r, 550));
    if (token !== '123456' && token !== '999999') {
      throw new Error('Invalid OTP. Please enter 123456 for demo verification.');
    }

    const profiles = this.getStoredProfiles();
    const existing = profiles[phone];

    if (existing) {
      return {
        profile: existing,
        userId: existing.id,
        isNewUser: !existing.role || !existing.full_name,
      };
    }

    // Create empty profile placeholder for new user
    const newId = `usr_${Date.now()}`;
    const newProfile: UserProfile = {
      id: newId,
      phone,
      full_name: '',
      email: '',
      role: null,
      avatar_url: null,
      created_at: new Date().toISOString(),
    };

    profiles[phone] = newProfile;
    this.saveStoredProfiles(profiles);

    return {
      profile: newProfile,
      userId: newId,
      isNewUser: true,
    };
  }

  static async saveProfile(profile: UserProfile): Promise<UserProfile> {
    await new Promise((r) => setTimeout(r, 450));
    const profiles = this.getStoredProfiles();
    const updated = {
      ...profile,
      updated_at: new Date().toISOString(),
    };
    profiles[profile.phone] = updated;
    this.saveStoredProfiles(profiles);
    return updated;
  }

  static getActiveSession(): { profile: UserProfile | null; userId: string; phone: string } | null {
    if (typeof window === 'undefined') return null;
    try {
      const data = localStorage.getItem(STORAGE_SESSION_KEY);
      if (!data) return null;
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  static saveSession(session: { profile: UserProfile | null; userId: string; phone: string } | null) {
    if (typeof window === 'undefined') return;
    if (!session) {
      localStorage.removeItem(STORAGE_SESSION_KEY);
    } else {
      localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
    }
  }
}
