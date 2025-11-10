/**
 * VCI and TCI Calculation from MODIS Data
 * Computes Vegetation Condition Index and Temperature Condition Index
 * for drought monitoring in Marsabit County, Kenya
 */
// Visualize the shapefile
Map.centerObject(marsabit, 8);
Map.addLayer(marsabit, {}, 'Marsabit Boundary');
// Define study period (2005-2024)
var startYear = 2005;
var endYear = 2024;
// Function to compute monthly averages
function computeMonthlyMean(collection, bandName) {
  return ee.ImageCollection.fromImages(
    ee.List.sequence(startYear, endYear).map(function(year) {
      return ee.List.sequence(1, 12).map(function(month) {
        var startDate = ee.Date.fromYMD(year, month, 1);
        var endDate = startDate.advance(1, 'month').advance(-1, 'day');
        var monthlyMean = collection.filterDate(startDate, endDate).mean().clip(marsabit);
        return monthlyMean.set({
          'system:time_start': startDate.millis(),
          'month': month,
          'year': year
        }).rename(bandName);
      });
    }).flatten()
  );
}
// Load and process MODIS NDVI
var modisNDVI = ee.ImageCollection("MODIS/061/MOD13A2") 
                  .filterBounds(marsabit)
                  .filterDate(ee.Date.fromYMD(startYear, 1, 1), ee.Date.fromYMD(endYear, 12, 31))
                  .select("NDVI")
                  .map(function(image) { return image.clip(marsabit).unmask(); });
var monthlyNDVI = computeMonthlyMean(modisNDVI, "NDVI");
print("monthlyNDVI Image Collection:", monthlyNDVI);
// Load and process MODIS LST
var modisLST = ee.ImageCollection("MODIS/006/MOD11A2")
                  .filterBounds(marsabit)
                  .filterDate(ee.Date.fromYMD(startYear, 1, 1), ee.Date.fromYMD(endYear, 12, 31))
                  .select("LST_Day_1km") // Ensure selecting daytime LST
                  .map(function(image) {
                    return image.updateMask(image.neq(0)) // Mask invalid values (0)
                                .divide(50) // Convert to Kelvin
                                .subtract(273.15) // Convert to Celsius
                                .clip(marsabit)
                                .copyProperties(image, ['system:time_start']); // Preserve time metadata
                  });
// Compute monthly LST
var monthlyLST = computeMonthlyMean(modisLST, "LST");
// Load and assign LULC (Latest Available ESA WorldCover - 2021)
var lulc2021 = ee.Image("ESA/WorldCover/v200/2021").clip(marsabit).select("Map");
// Compute VCI, and TCI indices
var vci = monthlyNDVI.map(function(image) {
  var min = monthlyNDVI.reduce(ee.Reducer.min()).unmask(); 
var max = monthlyNDVI.reduce(ee.Reducer.max()).unmask();
  return image.subtract(min).divide(max.subtract(min)).rename("VCI").set('system:time_start', image.get('system:time_start'));
});
var tci = monthlyLST.map(function(image) {
  var min = monthlyLST.reduce(ee.Reducer.min());
  var max = monthlyLST.reduce(ee.Reducer.max());
  var tciImage = max.subtract(image).divide(max.subtract(min)).rename("TCI");  
  // Ensure system:time_start is correctly set
  return tciImage.set('system:time_start', ee.Date(image.get('system:time_start')).millis());
});
// Ensure collections are not empty
print("VCI Size:", vci.size());
print("TCI Size:", tci.size());
// Visualization parameters
var vciVis = {min: 0, max: 1, palette: ['brown', 'yellow', 'green']};
var tciVis = {min: 0, max: 1, palette: ['red', 'orange', 'blue']};
// Add SPI, VCI, and TCI to the map
Map.addLayer(vci.mean(), vciVis, 'VCI');
Map.addLayer(tci.mean(), tciVis, 'TCI');
// Generate Time Series Charts
var vciChart = ui.Chart.image.series({
  imageCollection: vci,
  region: marsabit.geometry(),
  reducer: ee.Reducer.mean(),
  scale: 1000,
  xProperty: 'system:time_start'
}).setOptions({title: 'VCI Time Series'});
var tciChart = ui.Chart.image.series({
  imageCollection: tci,
  region: marsabit.geometry(),
  reducer: ee.Reducer.mean(),
  scale: 1000,
  xProperty: 'system:time_start'
}).setOptions({title: 'TCI Time Series'});
print(vciChart);
print(tciChart);
print('VCI Stats:', vci.mean().reduceRegion({
  reducer: ee.Reducer.minMax().combine({
    reducer2: ee.Reducer.mean(), 
    sharedInputs: true
  }),
  geometry: marsabit.geometry(),
  scale: 1000,
  bestEffort: true
}));
print('TCI Stats:', tci.mean().reduceRegion({
  reducer: ee.Reducer.minMax().combine({
    reducer2: ee.Reducer.mean(), 
    sharedInputs: true
  }),
  geometry: marsabit.geometry(),
  scale: 1000,
  bestEffort: true
}));
