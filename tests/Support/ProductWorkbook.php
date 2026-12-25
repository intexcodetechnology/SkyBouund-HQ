<?php

namespace Tests\Support;

use App\Support\StoredZip;

/**
 * XLSX fixture with pictures, laid out the way Excel saves them:
 * "Place over Cells" pictures as anchored drawings, "Place in Cell" pictures as rich values.
 */
final class ProductWorkbook
{
    /**
     * @param  list<list<string>>  $rows
     * @param  array<int, string>  $floating  1-based sheet row => image bytes
     * @param  array<int, string>  $inCell  1-based sheet row => image bytes (placed in column F)
     */
    public static function make(array $rows, array $floating = [], array $inCell = []): string
    {
        $vm = [];
        foreach (array_keys($inCell) as $i => $row) {
            $vm[$row] = $i + 1;
        }
        $sheet = '';
        foreach ($rows as $index => $values) {
            $r = $index + 1;
            $cells = '';
            foreach ($values as $column => $value) {
                $ref = chr(65 + $column).$r;
                $cells .= $column === 5 && isset($vm[$r])
                    ? '<c r="'.$ref.'" t="e" vm="'.$vm[$r].'"><v>#VALUE!</v></c>'
                    : '<c r="'.$ref.'" t="inlineStr"><is><t>'.htmlspecialchars((string) $value, ENT_XML1, 'UTF-8').'</t></is></c>';
            }
            $sheet .= '<row r="'.$r.'">'.$cells.'</row>';
        }
        $ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
        $relNs = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
        $relType = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
        $entries = [
            '[Content_Types].xml' => '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
            '_rels/.rels' => '<Relationships '.$relNs.'><Relationship Id="rId1" Type="'.$relType.'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
            'xl/workbook.xml' => '<workbook '.$ns.'><sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>',
            'xl/_rels/workbook.xml.rels' => '<Relationships '.$relNs.'><Relationship Id="rId1" Type="'.$relType.'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
            'xl/worksheets/sheet1.xml' => '<worksheet '.$ns.'><sheetData>'.$sheet.'</sheetData>'.($floating ? '<drawing r:id="rId1"/>' : '').'</worksheet>',
        ];
        $media = 0;
        if ($floating) {
            $anchors = '';
            $rels = '';
            foreach ($floating as $row => $bytes) {
                $media++;
                $entries["xl/media/image{$media}.png"] = $bytes;
                $rels .= '<Relationship Id="rId'.$media.'" Type="'.$relType.'/image" Target="../media/image'.$media.'.png"/>';
                $anchors .= '<xdr:twoCellAnchor><xdr:from><xdr:col>5</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'.($row - 1).'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'.$row.'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'.($media + 1).'" name="Picture '.$media.'"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId'.$media.'"/></xdr:blipFill><xdr:spPr/></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>';
            }
            $entries['xl/worksheets/_rels/sheet1.xml.rels'] = '<Relationships '.$relNs.'><Relationship Id="rId1" Type="'.$relType.'/drawing" Target="../drawings/drawing1.xml"/></Relationships>';
            $entries['xl/drawings/drawing1.xml'] = '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="'.$relType.'">'.$anchors.'</xdr:wsDr>';
            $entries['xl/drawings/_rels/drawing1.xml.rels'] = '<Relationships '.$relNs.'>'.$rels.'</Relationships>';
        }
        if ($inCell) {
            $values = '';
            $relList = '';
            $relFile = '';
            $bks = '';
            $futures = '';
            foreach (array_values($inCell) as $i => $bytes) {
                $media++;
                $entries["xl/media/image{$media}.png"] = $bytes;
                $relList .= '<rel r:id="rId'.($i + 1).'"/>';
                $relFile .= '<Relationship Id="rId'.($i + 1).'" Type="'.$relType.'/image" Target="../media/image'.$media.'.png"/>';
                $values .= '<rv s="0"><v>'.$i.'</v><v>5</v></rv>';
                $futures .= '<bk><extLst><ext uri="{3e2802c4-a4d2-4d8b-9148-e3be6c30e623}"><xlrd:rvb i="'.$i.'"/></ext></extLst></bk>';
                $bks .= '<bk><rc t="1" v="'.$i.'"/></bk>';
            }
            $entries['xl/metadata.xml'] = '<metadata xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:xlrd="http://schemas.microsoft.com/office/spreadsheetml/2017/richdata"><metadataTypes count="1"><metadataType name="XLRICHVALUE"/></metadataTypes><futureMetadata name="XLRICHVALUE" count="'.count($inCell).'">'.$futures.'</futureMetadata><valueMetadata count="'.count($inCell).'">'.$bks.'</valueMetadata></metadata>';
            $entries['xl/richData/rdrichvalue.xml'] = '<rvData xmlns="http://schemas.microsoft.com/office/spreadsheetml/2017/richdata" count="'.count($inCell).'">'.$values.'</rvData>';
            $entries['xl/richData/rdrichvaluestructure.xml'] = '<rvStructures xmlns="http://schemas.microsoft.com/office/spreadsheetml/2017/richdata" count="1"><s t="_localImage"><k n="_rvRel:LocalImageIdentifier" t="i"/><k n="CalcOrigin" t="i"/></s></rvStructures>';
            $entries['xl/richData/richValueRel.xml'] = '<richValueRels xmlns="http://schemas.microsoft.com/office/spreadsheetml/2022/richvaluerel" xmlns:r="'.$relType.'">'.$relList.'</richValueRels>';
            $entries['xl/richData/_rels/richValueRel.xml.rels'] = '<Relationships '.$relNs.'>'.$relFile.'</Relationships>';
        }

        return StoredZip::pack($entries);
    }

    /** A small solid-colour PNG. */
    public static function png(int $red = 200, int $green = 30, int $blue = 30): string
    {
        $image = imagecreatetruecolor(40, 30);
        imagefill($image, 0, 0, imagecolorallocate($image, $red, $green, $blue));
        ob_start();
        imagepng($image);
        imagedestroy($image);

        return (string) ob_get_clean();
    }
}
