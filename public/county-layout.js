const ROWS=[
 [['Sussex',1],['Passaic',2],['Bergen',3]],
 [['Warren',0],['Morris',1],['Essex',2],['Hudson',3]],
 [['Hunterdon',1],['Somerset',2],['Union',3]],
 [['Mercer',1],['Middlesex',2],['Monmouth',3]],
 [['Gloucester',0],['Camden',1],['Burlington',2],['Ocean',3]],
 [['Salem',0],['Cumberland',1],['Atlantic',2]],
 [['Cape May',2]]
];
export const COUNTY_TILES=ROWS.flatMap((tiles,row)=>tiles.map(([county,col])=>({county,col,row})));
