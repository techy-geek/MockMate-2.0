import ImageKit from "imagekit";

const imagekit = new ImageKit({
    publicKey: "public_Qc5bG0YVpbb3Zt0F+Ojx4ebBST0=",
    privateKey: "private_AR6h8v19ixkwMgC3lh9igN0futw=",
    urlEndpoint: "https://ik.imagekit.io/wfcidss8u"
});

async function run() {
    try {
        const result = await imagekit.upload({
            file: "test_base64_string", // Not a real file, just testing auth
            fileName: "test.txt"
        });
        console.log("Success:", result);
    } catch (e) {
        console.error("Error:", e.message);
    }
}
run();
