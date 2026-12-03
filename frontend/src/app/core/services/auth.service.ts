import { Injectable, computed, signal } from '@angular/core';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private readyResolver: (() => void) | null = null;
  private readyPromise: Promise<void>;

  readonly user = signal<User | null>(null);
  readonly authReady = signal(false);
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly isFirebaseConfigured = computed(() => {
    const key = environment.firebase.apiKey;
    return Boolean(key && !key.includes('YOUR_FIREBASE'));
  });

  constructor() {
    this.readyPromise = new Promise<void>((resolve) => {
      this.readyResolver = resolve;
    });

    if (!this.isFirebaseConfigured()) {
      this.authReady.set(true);
      this.readyResolver?.();
      return;
    }

    try {
      this.app = getApps().length ? getApps()[0] : initializeApp(environment.firebase);
      this.auth = getAuth(this.app);

      onAuthStateChanged(this.auth, (firebaseUser) => {
        this.user.set(firebaseUser);
        if (!this.authReady()) {
          this.authReady.set(true);
          this.readyResolver?.();
        }
      });
    } catch (err) {
      console.error('[AuthService] Firebase initialization failed:', err);
      this.authReady.set(true);
      this.readyResolver?.();
    }
  }

  async waitForAuthReady(): Promise<void> {
    return this.readyPromise;
  }

  async getIdToken(): Promise<string | null> {
    const current = this.user();
    if (!current) return null;
    try {
      return await current.getIdToken();
    } catch {
      return null;
    }
  }

  async login(email: string, password: string): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase Authentication is not configured in src/environments/environment.ts.');
    }
    const credential = await signInWithEmailAndPassword(this.auth, email, password);
    return credential.user;
  }

  async signup(name: string, email: string, password: string): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase Authentication is not configured in src/environments/environment.ts.');
    }
    const credential = await createUserWithEmailAndPassword(this.auth, email, password);
    if (name.trim()) {
      await updateProfile(credential.user, { displayName: name.trim() });
    }
    this.user.set(this.auth.currentUser);
    return credential.user;
  }

  async loginWithGoogle(): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase Authentication is not configured in src/environments/environment.ts.');
    }
    const provider = new GoogleAuthProvider();
    const credential = await signInWithPopup(this.auth, provider);
    return credential.user;
  }

  async logout(): Promise<void> {
    if (!this.auth) return;
    await signOut(this.auth);
    this.user.set(null);
  }
}

