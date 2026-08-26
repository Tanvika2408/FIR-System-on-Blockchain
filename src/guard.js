import {auth, db} from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
import {doc, getDoc} from "firebase/firestore";

export let currentUser = null;


//callback- a function argument to another function
//dashboards will import it.
export function requireAuth(callback){
    //initialized used so that it doesn't loop infinitely
    let initialised = false;
   //onAuthStateChanged-async func will run once page load even if user is logged in.
    onAuthStateChanged(auth, async (user) => {
        //if user has not logged in
        if(!user){
            currentUser = null;

            if(!initialised) alert("Please Login First");
                initialised = true;
                //alert only once due to initialize
                window.location.href = "index.html";
                return;
        }
        //if user has logged in
        currentUser = user;
        if(allowedRoles) {
            let snap;
            try {
                snap = await getDoc(doc(db, "User", user.uid));
            } catch(err) {
                console.error(err);
                alert("Unable to verify your account, Please log in again.");
                window.location.href = "index1.html";
                return;
            }

            const userData = snap.exists() ? snap.data() : null;

            if(!userData || !allowedRoles.includes(userData.role)) {
                alert("Unauthorized access");
                window.location.href = "index1.html";
                return;
            }
            if(initialised) return;
            initialised = true;
            callback(user, userData);
        } else {
            if (initialised) return;
            initialised = true;
            callback(user);
        }
        });
    }
