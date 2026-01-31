const axios = require('axios');

// ==========================================
// 1. CONFIGURATION (Replace with your actual keys)
// ==========================================
const config = {
    // Cloud URL (Standard for all Community/Enterprise users)
    authUrl: "https://cloud.uipath.com/identity_/connect/token",
    
    // Structure: https://cloud.uipath.com/[OrganizationName]/[TenantName]/orchestrator_
    baseUrl: "https://cloud.uipath.com/project_organization/DefaultTenant/orchestrator_",
    
    clientId: "c0fa3172-3496-4961-8a89-766fe4c94515",      // From External Apps
    clientSecret: "*kFKO)?eUTJ1bP@QwoT5o@PWGK3fG4g)EYdlgNnp0a5g~Zw1$WQP$^1PCIG$LvEA", // From External Apps
    folderId: "7370345",                  // Your Folder ID (OrganizationUnitId)
    processName: "CryptoFetcher_Process", // The name you gave the Process in Orchestrator
    
    // Scopes selected in External Apps
    scope: "OR.Jobs OR.Jobs.Write OR.Execution OR.Folders" 
};

// ==========================================
// 2. HELPER FUNCTIONS
// ==========================================

// A. Authenticate and get Bearer Token
// A. Authenticate and get Bearer Token
async function getAccessToken() {
    try {
        // FIX: UiPath requires "application/x-www-form-urlencoded", NOT JSON.
        const params = new URLSearchParams();
        params.append('grant_type', 'client_credentials');
        params.append('client_id', config.clientId);
        params.append('client_secret', config.clientSecret);
        params.append('scope', config.scope);

        const response = await axios.post(config.authUrl, params, {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });

        return response.data.access_token;
    } catch (error) {
        console.error("Auth Error:", error.response ? error.response.data : error.message);
        throw new Error("Failed to authenticate with UiPath");
    }
}

// B. Get the Release Key (The unique ID for your Process)
async function getReleaseKey(token) {
    try {
        const url = `${config.baseUrl}/odata/Releases?$filter=Name eq '${config.processName}'`;
        const response = await axios.get(url, {
            headers: { 
                "Authorization": `Bearer ${token}`,
                "X-UIPATH-OrganizationUnitId": config.folderId 
            }
        });
        
        if (response.data.value.length === 0) throw new Error("Process not found!");
        return response.data.value[0].Key;
    } catch (error) {
        console.error("Get Release Key Error:", error.response ? error.response.data : error.message);
        throw error;
    }
}

// C. Poll the Job Status until it finishes
async function waitForJobCompletion(token, jobId) {
    return new Promise((resolve, reject) => {
        console.log(`⏳ Waiting for Job #${jobId} to finish...`);
        
        const interval = setInterval(async () => {
            try {
                const url = `${config.baseUrl}/odata/Jobs(${jobId})`;
                const response = await axios.get(url, {
                    headers: { 
                        "Authorization": `Bearer ${token}`,
                        "X-UIPATH-OrganizationUnitId": config.folderId 
                    }
                });

                const jobState = response.data.State; // "Pending", "Running", "Successful", "Faulted"

                if (jobState === "Successful") {
                    clearInterval(interval);
                    // Parse the Output Arguments (UiPath returns them as a JSON string)
                    const outputs = JSON.parse(response.data.OutputArguments);
                    resolve(outputs);
                } else if (jobState === "Faulted" || jobState === "Stopped") {
                    clearInterval(interval);
                    reject(new Error(`Job failed with state: ${jobState}`));
                }
                // If "Running" or "Pending", do nothing and wait for next loop
            } catch (err) {
                clearInterval(interval);
                reject(err);
            }
        }, 3000); // Check every 3 seconds
    });
}

// ==========================================
// 3. MAIN EXPORTED FUNCTION
// ==========================================

async function runCryptoBot(cryptoName) {
    try {
        console.log("1. Authenticating...");
        const token = await getAccessToken();

        console.log("2. Fetching Process Key...");
        const releaseKey = await getReleaseKey(token);

        console.log(`3. Starting Bot for ${cryptoName}...`);
        const startJobUrl = `${config.baseUrl}/odata/Jobs/UiPath.Server.Configuration.OData.StartJobs`;
        
        const startResponse = await axios.post(startJobUrl, {
            startInfo: {
                ReleaseKey: releaseKey,
                Strategy: "ModernJobsCount",
                JobsCount: 1,
                // Input arguments must be a stringified JSON object
                InputArguments: JSON.stringify({ in_Cryptoname: cryptoName }) 
            }
        }, {
            headers: { 
                "Authorization": `Bearer ${token}`,
                "X-UIPATH-OrganizationUnitId": config.folderId,
                "Content-Type": "application/json"
            }
        });

        const jobId = startResponse.data.value[0].Id;
        console.log(`✅ Job Started! ID: ${jobId}`);

        // 4. Wait for results (Polling)
        const results = await waitForJobCompletion(token, jobId);
        console.log("🎉 Bot Finished! Result:", results);
        
        return results.out_Price; // Return just the price to your frontend

    } catch (error) {
        console.error("❌ Bot Execution Failed:", error.message);
        throw error;
    }
}

// Export the function to use in your Express Routes
module.exports = { runCryptoBot };

// --- TEST RUN (Uncomment to test this file directly) ---
// runCryptoBot("Bitcoin");