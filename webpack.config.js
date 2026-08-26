const path = require('path');

module.exports = {
    mode: "development",
  // The entry point file described above
  entry: {

  auth: './src/index1.js',
  fir: './src/fir.js',
  user_dash: './src/user_dash.js',
  admin_dash: './src/admin_dash.js',
  immut: './src/immut.js',
  officer_dash: './src/officer_dash.js',
  edit_fir: './src/edit_fir.js'},
  // The location of the build folder described above
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].bundle.js'
  },
  // Optional and for development only. This provides the ability to
  // map the built code back to the original source format when debugging.

  module:{
    rules: [
      {
        test: /\.js$/,
        type: "javascript/auto" 
      }
    ]
  },
  resolve: {
    extensions: [".js"]
  },
  devtool: 'eval-source-map',
};