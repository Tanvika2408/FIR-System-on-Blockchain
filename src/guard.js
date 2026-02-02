import {auth} from "./firebase.js";
import { onAuthStateChanged } from "firebase/auth";
export let currentUser = null;

//initialized used so that it doesn't loop infinitely
let initialised = false;
//callback- a function argument to another function
//dashboards will import it.
export function requireAuth(callback){
   //onAuthStateChanged-async func will run once page load even if user is logged in.
    onAuthStateChanged(auth, (user) => {
        //if user has not logged in
        if(!user){
            
            if(!initialised)
            {    initialised = true;
                //alert only once due to initialize
                alert("Please Login First");
                window.location.href = "index.html";

            } return;
        }
        //if user has logged in
        currentUser = user;
        if(!initialised){
            initialised = true; 
            //will call other functions like page load etc. since user is now authenticated.
            callback(user);}
        });
    }
