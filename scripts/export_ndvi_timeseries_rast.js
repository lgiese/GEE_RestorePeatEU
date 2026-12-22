/***************************************************************
 * Export of monthly NDVI median composites from Landsat 4, 5, 7
 * and 8 (Collection 2, Level 2) for a study area.
 *
 * Output: 12 exports (one image per month), each with one band
 *         per year with available data, e.g. 'NDVI_1984', ...
 * Unit:   dimensionless (-1 to 1)
 ***************************************************************/

// ======================= USER INPUT ======================= //

// Study area: drawn geometry / imported feature collection ('nsm')
var aoi = ee.FeatureCollection(nsm).first().geometry();

// Alternative: select a polygon from an asset via its 'ID' attribute
// var aoi = ee.FeatureCollection('projects/<your-project>/assets/<peat_shapes>')
//   .filter(ee.Filter.eq('ID', 'EU_1623481'))
//   .geometry();

var CONFIG = {
  name:          'nsm_square',  // Prefix for file names
  folder:        'ndvi_ts',     // Folder in Google Drive
  startYear:     1984,
  endYear:       2024,
  maxCloudCover: 80,            // Scene-level cloud cover threshold in %
  scale:         30             // Export resolution in m (native Landsat)
};

// ===================== DATA PREPARATION ===================== //

/**
 * Masks clouds and saturated pixels and applies the Collection 2
 * Level 2 scale factors.
 * QA_PIXEL bits 0-5: fill, dilated cloud, cirrus (L8-9, only; unused
 * in L4-7), cloud, cloud shadow, snow.
 * Adapted from https://gis.stackexchange.com/questions/425159
 * (implemented by Marvin Ludwig).
 */
function maskAndScale(img) {
  var qaMask  = img.select('QA_PIXEL').bitwiseAnd(parseInt('111111', 2)).eq(0);
  var satMask = img.select('QA_RADSAT').eq(0);
  var optical = img.select('SR_B.').multiply(0.0000275).add(-0.2);

  return img.addBands(optical, null, true)
    .updateMask(qaMask)
    .updateMask(satMask);
}

/**
 * Returns a function that computes NDVI = (NIR - RED) / (NIR + RED)
 * for the given sensor-specific band names.
 */
function addNDVI(nirBand, redBand) {
  return function (img) {
    return ee.Image(img.normalizedDifference([nirBand, redBand])
      .rename('NDVI')
      .copyProperties(img, ['system:time_start']));
  };
}

/**
 * Loads, filters, masks and converts a Landsat collection to NDVI.
 */
function loadLandsat(collectionId, redBand, nirBand) {
  return ee.ImageCollection(collectionId)
    .filterBounds(aoi)
    .filter(ee.Filter.calendarRange(CONFIG.startYear, CONFIG.endYear, 'year'))
    .filter(ee.Filter.lt('CLOUD_COVER', CONFIG.maxCloudCover))
    .select([redBand, nirBand, 'QA_PIXEL', 'QA_RADSAT'])
    .map(maskAndScale)
    .map(addNDVI(nirBand, redBand));
}

// Merge all sensors (L4/5/7: RED = B3, NIR = B4; L8: RED = B4, NIR = B5)
var ndviCollection = loadLandsat('LANDSAT/LT04/C02/T1_L2', 'SR_B3', 'SR_B4')
  .merge(loadLandsat('LANDSAT/LT05/C02/T1_L2', 'SR_B3', 'SR_B4'))
  .merge(loadLandsat('LANDSAT/LE07/C02/T1_L2', 'SR_B3', 'SR_B4'))
  .merge(loadLandsat('LANDSAT/LC08/C02/T1_L2', 'SR_B4', 'SR_B5'))
  .merge(loadLandsat('LANDSAT/LC09/C02/T1_L2', 'SR_B4', 'SR_B5'))
  .sort('system:time_start');

/**
 * Creates a multiband image for a given month with one median
 * NDVI band per year. Years without any scene are skipped.
 */
function monthlyStack(month) {
  var monthColl = ndviCollection
    .filter(ee.Filter.calendarRange(month, month, 'month'));

  // Only years that actually contain scenes for this month
  var years = monthColl.aggregate_array('system:time_start')
    .map(function (t) { return ee.Date(t).get('year'); })
    .distinct()
    .sort();

  var yearlyMedians = ee.ImageCollection.fromImages(years.map(function (year) {
    return monthColl
      .filter(ee.Filter.calendarRange(year, year, 'year'))
      .median()
      .rename('NDVI');
  }));

  var bandNames = years.map(function (year) {
    return ee.String('NDVI_').cat(ee.Number(year).format('%d'));
  });

  return yearlyMedians.toBands()
    .rename(bandNames)
    .clip(aoi)
    .toFloat();
}

// ========================== EXPORT ========================== //

print('Study area', aoi);
print('Total number of Landsat scenes', ndviCollection.size());

// Client-side loop: creates the 12 export tasks (no computation)
for (var month = 1; month <= 12; month++) {
  var monthStr = ('0' + month).slice(-2);
  var fileName = CONFIG.name + '_NDVI_' + monthStr;
  var image    = monthlyStack(month);

  print('Month ' + monthStr, image.bandNames());

  Export.image.toDrive({
    image:          image,
    description:    fileName,
    fileNamePrefix: fileName,
    folder:         CONFIG.folder,
    region:         aoi,
    scale:          CONFIG.scale,
    maxPixels:      1e9
  });
}
// -> Then start each export in the "Tasks" tab (upper right corner).
