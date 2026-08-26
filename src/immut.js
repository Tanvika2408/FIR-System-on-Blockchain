import {collection,addDoc,query,where,orderBy,limit,getDocs, getDoc,doc,serverTimestamp
} from "firebase/firestore";
import { db } from "./firebase.js";
import CryptoJS from "crypto-js";

// HASH
function sha256(message) {
  return CryptoJS.SHA256(message).toString(CryptoJS.enc.Hex);
}
export { sha256 };

//STABLE STRINGIFY
function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") {
    return JSON.stringify(obj);
  }

  if (Array.isArray(obj)) {
    return `[${obj.map(stableStringify).join(",")}]`;
  }

  return `{${Object.keys(obj)
    .sort()
    .map(k => `"${k}":${stableStringify(obj[k])}`)
    .join(",")}}`;
}
export { stableStringify };

export function extractFirContent(fir) {
  return {
    firId: fir?.firId ?? null,
    userId: fir?.userId ?? null,
    policeStation: fir?.policeStation ?? "",
    district: fir?.district ?? "",
    complainant: fir?.complainant ?? {},
    incident: fir?.incident ?? {},
    personsInvolved: fir?.personsInvolved ?? {},
    propertyDetails: fir?.propertyDetails ?? ""
  };
}


//GET LAST HASH

async function getLastHash(firId) {
  const q = query(
    collection(db, "immutableLogs"),
    where("firId", "==", firId),
    orderBy("timestamp", "desc"),
    limit(1)
  );

  const snap = await getDocs(q);
  return snap.empty ? "GENESIS_HASH" : snap.docs[0].data().hash;
}

//ADD IMMUTABLE BLOCK

export async function addImmutableRecord( firId, action, firContent) {
  const prevHash = await getLastHash(firId);
  const timestamp = Date.now();
  const dataHash = sha256(extractFirContent(firContent));

  const hash = sha256(
    stableStringify({ prevHash, timestamp, dataHash })
  );

  await addDoc(collection(db, "immutableLogs"), {
    firId,
    action,
    dataHash,
    prevHash,
    hash,
    timestamp,
    createdAt: serverTimestamp()
  });

  return {prevHash,  hash, dataHash, timestamp}
}


   //VERIFY FIR CHAIN

export async function verifyChain(firId) {
  if(!firId) {
    throw new Error("verifyChain requires a firId");
  }

  const q = query(
    collection(db, "immutableLogs"),
    where("firId", "==", firId),
    orderBy("timestamp", "asc")
  );

  const snap = await getDocs(q);

  // 🟡 No logs → original FIR, untouched
  if (snap.empty) {
    return { ok: true, status: "NO_LOGS" };
  }

  const blocks = snap.docs.map(d => d.data());
  let prevHash = "GENESIS_HASH";

  // 1️) Verify blockchain
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];

    const expectedHash = sha256(
      stableStringify({ prevHash, timestamp: b.timestamp, dataHash: b.dataHash })
    );

    if (expectedHash !== b.hash) {
      return { ok: false, status: "CHAIN_TAMPERED", block: i };
    }

    prevHash = b.hash;
  }

  // 2️) Verify FIR content
  const firSnap = await getDoc(doc(db, "FIRs", firId));
  if (!firSnap.exists()) {
    return { ok: false, status: "FIR_MISSING" };
  }

  const fir = firSnap.data();
  const lastBlock = blocks[blocks.length - 1];

  const recalculatedDataHash = sha256(
    stableStringify(extractFirContent(fir))
  );

  if (recalculatedDataHash !== lastBlock.dataHash) {
    return { ok: false, status: "FIR_TAMPERED" };
  }

  return { ok: true, status: "VERIFIED" };
}
