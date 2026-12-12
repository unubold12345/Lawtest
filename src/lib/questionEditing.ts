// Questions live only in the data/*.json files. The live site cannot write files, so question
// editing exists only under `next dev`; an edit goes live with the next commit and deploy.
export const QUESTION_EDITING = process.env.NODE_ENV === "development";
