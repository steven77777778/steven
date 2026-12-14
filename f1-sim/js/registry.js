// Every lit material registers here so the cascaded-shadow system can patch it.
export const litMaterials = [];
export function lit(mat, patch) { if (patch) mat.userData.patch = patch; litMaterials.push(mat); return mat; }
