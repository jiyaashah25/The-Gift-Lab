import { Injectable, computed, signal } from '@angular/core';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { environment } from '../../../environments/environment';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private readyResolver: (() => void) | null = null;
  private readyPromise: Promise<void>;

  readonly user = signal<User | null>(null);
  readonly authReady = signal(false);
  readonly authLoading = computed(() => !this.authReady());
  readonly authStatus = computed<AuthStatus>(() => {
    if (!this.authReady()) return 'loading';
    return this.user() !== null ? 'authenticated' : 'unauthenticated';
  });
  readonly isAuthenticated = computed(() => this.authReady() && this.user() !== null);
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

      setPersistence(this.auth, browserLocalPersistence).catch(() => {
        // Fallback silently if browser storage restricts explicit persistence
      });

      const resolveReady = () => {
        if (!this.authReady()) {
          this.authReady.set(true);
          this.readyResolver?.();
        }
      };

      onAuthStateChanged(this.auth, (firebaseUser) => {
        this.user.set(firebaseUser);
        resolveReady();
      });

      this.auth.authStateReady().then(() => {
        if (this.auth) {
          this.user.set(this.auth.currentUser);
        }
        resolveReady();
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
    await this.waitForAuthReady();
    const current = this.auth?.currentUser ?? this.user();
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
    try {
      const credential = await signInWithEmailAndPassword(this.auth, email, password);
      this.user.set(credential.user);
      this.authReady.set(true);
      return credential.user;
    } catch (err) {
      throw new Error(this.formatAuthError(err));
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    if (!this.auth) {
      throw new Error('Firebase Authentication is not configured in src/environments/environment.ts.');
    }

    try {
      await sendPasswordResetEmail(this.auth, email);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      switch (code) {
        case 'auth/user-not-found':
          return;
        case 'auth/invalid-email':
          throw new Error('Please enter a valid email address.');
        case 'auth/too-many-requests':
          throw new Error('Too many requests. Please wait a while before trying again.');
        case 'auth/network-request-failed':
          throw new Error('Network error while contacting Firebase. Check your internet connection.');
        case 'auth/operation-not-allowed':
          throw new Error('Password reset is not enabled for this Firebase project.');
        default:
          throw new Error('Unable to send a password reset email right now. Please try again later.');
      }
    }
  }

  async signup(name: string, email: string, password: string): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase Authentication is not configured in src/environments/environment.ts.');
    }
    try {
      const credential = await createUserWithEmailAndPassword(this.auth, email, password);
      if (name.trim()) {
        await updateProfile(credential.user, { displayName: name.trim() });
      }
      // Verification mail is best-effort: the account exists either way, and the backend
      // keeps invitations and test mail locked until the address is verified.
      try {
        await sendEmailVerification(credential.user);
      } catch (verificationErr) {
        console.error('[AuthService] Could not send verification email', verificationErr);
      }
      await credential.user.getIdToken(true);
      this.user.set(this.auth.currentUser);
      return credential.user;
    } catch (err) {
      throw new Error(this.formatAuthError(err));
    }
  }

  async loginWithGoogle(): Promise<User> {
    if (!this.auth) {
      throw new Error('Firebase Authentication is not configured in src/environments/environment.ts.');
    }
    try {
      const provider = new GoogleAuthProvider();
      const credential = await signInWithPopup(this.auth, provider);
      this.user.set(credential.user);
      this.authReady.set(true);
      return credential.user;
    } catch (err) {
      throw new Error(this.formatAuthError(err));
    }
  }

  private formatAuthError(err: unknown): string {
    const code = (err as { code?: string } | null)?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Please check your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Try logging in instead.';
      case 'auth/weak-password':
        return 'Password is too weak. Please use at least 6 characters.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/operation-not-allowed':
        return 'This sign-in method is not enabled in Firebase Console yet.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in popup was closed before completing login.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase. Check your internet connection.';
      default:
        return err instanceof Error ? err.message : 'Authentication failed.';
    }
  }

  async logout(): Promise<void> {
    if (!this.auth) return;
    await signOut(this.auth);
    this.user.set(null);
  }
}