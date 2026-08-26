import { ethers } from "ethers";

// UI Helper
function showStatus(message, isError = false) {
  const el = document.getElementById("walletStatus");
  if (!el) return;

  el.textContent = message;
  el.style.color = isError ? "red" : "green";
}

//Detect MetaMask 
export function detectMetaMask() {
  if (!window.ethereum) {
    showStatus("❌ MetaMask not installed", true);
    return false;
  }
  return true;
}

// Authenticate
export async function authenticateWithMetaMask() {
  try {
    if (!detectMetaMask()) return null;

    showStatus("🔄 Connecting to MetaMask...");

    const provider = new ethers.providers.Web3Provider(window.ethereum);
    await provider.send("eth_requestAccounts", []);

    const signer = provider.getSigner();
    const walletAddress = await signer.getAddress();

    if (!walletAddress) {
      showStatus("❌ Wallet address not found", true);
      return null;
    }

    const message = `Authenticate FIR System
Wallet: ${walletAddress}
Timestamp: ${Date.now()}`;

    const signature = await signer.signMessage(message);
    const recovered = ethers.utils.verifyMessage(message, signature);
    if(recovered.toLowerCase() !== walletAddress.toLowerCase()) {
      showStatus("❌ Signature verification failed", true);
      return null;
    }

    
    showStatus("✅ Wallet authenticated");

    return {
      walletAddress: walletAddress.toLowerCase(),
      message,
      signature
    };

  } catch (error) {
    console.error(error);

    if (error.code === 4001) {
      showStatus("⚠️ MetaMask request rejected", true);
    } else {
      showStatus("❌ MetaMask authentication failed", true);
    }

    return null;
  }
}
