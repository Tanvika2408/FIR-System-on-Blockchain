import {auth, db} from './firebase';
import {EmailAuthProvider, linkWithCredential} from 'firebase/auth';
import {doc, updateDoc, serverTimestamp} from 'firebase/firestore';

export async function linkEmailToAccount(email, password) {
    const user = auth.currentUser;
    if(!user) throw new Error("You must be logged in.");

    const trimmedEmail = (email || "").trim();
    if(!trimmedEmail || !password) {
        throw new Error("Email and password are required.");
    }
    if(password.length < 6) {
        throw new Error("Password must be at least 6 characters");
    }

    const credential = EmailAuthProvider.credential(trimmedEmail, password);
    await linkWithCredential(user, credential);

    await updateDoc(doc(db, "User", user.uid), {
        email: trimmedEmail,
        emailLinkedAt: serverTimestamp()
    });

    return trimmedEmail;
}