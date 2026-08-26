import{ db, auth} from "./firebase.js";
import { currentUser, requireAuth} from "./guard.js";
import { collection, getDoc, doc, addDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { addImmutableRecord, sha256, stableStringify} from "./immut.js";

//FIR ID GENERATOR

function generateFIRId(){//to generate a random id
    const date = new Date().toISOString().slice(0,10).replace(/-/g, "");
    const random =Math.floor(100000 + Math.random()*900000);
    return `FIR-${date}-${random}`;
}
requireAuth(() => {
    const form = document.getElementById("firForm");
    const submitBtn = document.getElementById("submitBtn");

    form.addEventListener("submit", async(e) => {
        e.preventDefault();

        if(!document.getElementById("agree").checked){
            alert("please confirm the declaration");
            return;
        }
    submitBtn.disabled =  true;
submitBtn.textContent ="Submitting...";
 
try{
    const firId = generateFIRId();
    const data = {
        firId,
        userId: currentUser.uid,
        policeStation: document.getElementById("policeStation").value.trim(),
        district: document.getElementById("district").value.trim(),
       
       complainant: {
        name: document.getElementById("cName").value.trim(),
        guardian: document.getElementById("guardian").value.trim(),
        age: document.getElementById("cAge").value || null,
        gender: document.getElementById("cGender").value.trim(),
        phone: document.getElementById("cPhone").value.trim(),
        email: document.getElementById("cEmail").value.trim(),
        permAddress: document.getElementById("permAddress").value.trim(),
        presentAddress: document.getElementById("presentAddress").value.trim()},
       
       
       incident:{
        time: document.getElementById("incidentTime").value||null,
        place: document.getElementById("incidentPlace").value.trim(),
        crimeType: document.getElementById("crimeType").value,
        description: document.getElementById("incidentDescription").value.trim()

       },

       personsInvolved:{
        victims: document.getElementById("victims").value.trim(),
        suspects: document.getElementById("suspects").value.trim(),
        witnesses: document.getElementById("witnesses").value.trim()
       },
       
      propertyDetails: document.getElementById("propertyDetails").value.trim(),
 };
const action ="FIR_FILED"; 
const dataHash = sha256(stableStringify({ action, data }));
const userSnap = await getDoc(doc(db, "User", currentUser.uid));

if (!userSnap.exists()) {
  throw new Error("User profile not found. Please re-login.");
}

if (userSnap.data().role !== "user" && userSnap.data().role !== "officer") {
  throw new Error("Only users and officers can file FIRs.");
}
 //store FIR with custom id
await setDoc(doc(db, "FIRs", firId), {...data, dataHash});

// 🔐 ADD TO IMMUTABLE LOG
await addImmutableRecord(firId, action, data);

alert(`FIR submitted Successfully1 \n FIR ID: ${firId}`);
await logAudit(action, { firId });

const role = currentUser.role; // or fetch from Users collection

if (role === "officer") {
  window.location.href = "officer_dash.html";
} else {
  window.location.href = "user_dash.html";
}
}
catch(error){
    console.error(error);
    alert("error submitting fir");
    submitBtn.disabled = false;
    submitBtn.textContent="Submit FIR";
}
    });
});



//use log_audit !!!!!!
async function logAudit(action, details = {}) {
  const user = auth.currentUser;
  if (!user) return;

  await addDoc(collection(db, "audit_logs"), {
    actorId: user.uid,
    actorEmail: user.email,
    action,
    details,
    timestamp: serverTimestamp()
  });
}
