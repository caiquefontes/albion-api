let array = [];
let arrayLocais = [];

// Lista de cidades principais que devem vir pré-selecionadas
const cidadesPadrao = [
    "Caerleon",
    "Lymhurst",
    "Thetford",
    "Fort Sterling",
    "Martlock",
    "Bridgewatch"
];

// Preenche select option itens
$.getJSON("./assets/res/items.json", function (data) {
    data.map(function (item) {
        try {
            let local = new Object();
            local.name = item.LocalizedNames.ptbr;
            local.value = item.UniqueName;
            array.push(local);
        } catch (error) {
            console.log('Error: ' + error);
        }
    });
    $.each(array, function (i, item) {
        $('#items').append($('<option>', {
            value: item.value,
            text: item.name
        }));
    });
});

// Preenche select option lugares (todas as cidades)
$.getJSON("./assets/res/world.json", function (data) {
    data.map(function (item) {
        try {
            let local = new Object();
            if (!(item.UniqueName.includes('ISLAND'))) {
                local.name = item.UniqueName;
                local.value = item.UniqueName;
                arrayLocais.push(local);
            }
        } catch (error) {
            console.log('Error: ' + error);
        }
    });

    // Inicializa o Select2 primeiro
    $('#locais').select2();

    // Adiciona todas as cidades como opções
    $.each(arrayLocais, function (i, item) {
        $('#locais').append($('<option>', {
            value: item.value,
            text: item.name
        }));
    });

    // Define as cidades padrão como selecionadas
    $('#locais').val(cidadesPadrao);
    $('#locais').trigger('change');
});

$('#items').select2();

function pesquisarTabela() {
    $('#tabela-precos tbody').html('');
    $('#loading').show();

    let item = $("#items").children("option:selected").val();
    let qualidade = $("#qualidade").children("option:selected").val();
    
    if (!item) {
        $('#loading').hide();
        alert('Selecione um item para pesquisar.');
        return;
    }

    // Pega as cidades selecionadas
    let locais = "";
    $.each($("#locais option:selected"), function(){
        locais += $(this).val() + ',';
    });
    // Remove a última vírgula
    locais = locais.replace(/,$/, '');

    if (!locais) {
        $('#loading').hide();
        alert('Selecione ao menos uma cidade.');
        return;
    }

    let cidadesSelecionadas = [];
    $.each($("#locais option:selected"), function(){
        cidadesSelecionadas.push($(this).val());
    });

    let URLPrecos = "https://www.albion-online-data.com/api/v2/stats/prices/" + item + "?locations=" + locais + "&qualities=" + qualidade;
    let URLHistory = "https://www.albion-online-data.com/api/v2/stats/history/" + item + "?locations=" + locais + "&qualities=" + qualidade;

    // Faz as duas requisições em paralelo
    $.when(
        $.ajax({ url: URLPrecos }),
        $.ajax({ url: URLHistory })
    ).done(function (resPrecos, resHistory) {
        $('#loading').hide();

        let resultPrecos = resPrecos[0];
        let resultHistory = resHistory[0];

        if (!resultPrecos || resultPrecos.length === 0) {
            $('#tabela-precos tbody').append(
                '<tr><td colspan="8" class="text-center text-muted">Nenhum resultado encontrado para esta pesquisa.</td></tr>'
            );
            return;
        }

        // Agrupa dados de histórico por cidade (soma quantidades)
        let dadosHistory = {};
        if (resultHistory) {
            resultHistory.forEach(function (h) {
                // O campo no history é "location", não "city"
                let nomeCidade = h.location || h.city;
                if (!dadosHistory[nomeCidade]) {
                    dadosHistory[nomeCidade] = 0;
                }
                if (h.data) {
                    h.data.forEach(function (d) {
                        if (d.item_count > 0) {
                            dadosHistory[nomeCidade] += d.item_count;
                        }
                    });
                }
            });
        }

        // Agrupa resultados de preços por cidade
        let dadosPorCidade = {};
        resultPrecos.forEach(function (r) {
            if (!dadosPorCidade[r.city]) {
                dadosPorCidade[r.city] = {
                    sell_price_min: '-',
                    sell_price_max: '-',
                    buy_price_min: '-',
                    buy_price_max: '-'
                };
            }
            if (r.sell_price_min > 0) {
                if (dadosPorCidade[r.city].sell_price_min === '-' || r.sell_price_min < dadosPorCidade[r.city].sell_price_min) {
                    dadosPorCidade[r.city].sell_price_min = r.sell_price_min;
                }
            }
            if (r.sell_price_max > 0) {
                if (dadosPorCidade[r.city].sell_price_max === '-' || r.sell_price_max > dadosPorCidade[r.city].sell_price_max) {
                    dadosPorCidade[r.city].sell_price_max = r.sell_price_max;
                }
            }
            if (r.buy_price_min > 0) {
                if (dadosPorCidade[r.city].buy_price_min === '-' || r.buy_price_min < dadosPorCidade[r.city].buy_price_min) {
                    dadosPorCidade[r.city].buy_price_min = r.buy_price_min;
                }
            }
            if (r.buy_price_max > 0) {
                if (dadosPorCidade[r.city].buy_price_max === '-' || r.buy_price_max > dadosPorCidade[r.city].buy_price_max) {
                    dadosPorCidade[r.city].buy_price_max = r.buy_price_max;
                }
            }
        });

        // Monta as linhas da tabela apenas para as cidades selecionadas
        cidadesSelecionadas.forEach(function (cidade) {
            let dados = dadosPorCidade[cidade];
            let hist = dadosHistory[cidade];

            if (dados) {
                let qtdTotal = hist || 0;

                let linha = '<tr>' +
                    '<td><strong>' + cidade + '</strong></td>' +
                    '<td class="text-success">' + formatarPreco(dados.sell_price_min) + '</td>' +
                    '<td class="text-success">' + formatarPreco(dados.sell_price_max) + '</td>' +
                    '<td class="text-danger">' + formatarPreco(dados.buy_price_min) + '</td>' +
                    '<td class="text-danger">' + formatarPreco(dados.buy_price_max) + '</td>' +
                    '<td class="text-info">' + formatarQuantidade(qtdTotal) + '</td>' +
                    '<td>' + calcularLucro(dados.buy_price_min, dados.sell_price_min) + '</td>' +
                    '<td>' + calcularLucro(dados.buy_price_max, dados.sell_price_max) + '</td>' +
                    '</tr>';
                $('#tabela-precos tbody').append(linha);
            } else {
                let linha = '<tr>' +
                    '<td><strong>' + cidade + '</strong></td>' +
                    '<td colspan="8" class="text-muted text-center">Sem dados</td>' +
                    '</tr>';
                $('#tabela-precos tbody').append(linha);
            }
        });

    }).fail(function () {
        $('#loading').hide();
        alert('Erro ao consultar a API. Tente novamente.');
    });
}

function formatarPreco(valor) {
    if (valor === '-' || valor === 0) return '-';
    return Number(valor).toLocaleString('pt-BR');
}

function formatarQuantidade(valor) {
    if (!valor || valor === 0) return '-';
    return Number(valor).toLocaleString('pt-BR');
}

function calcularLucro(compra, venda) {
    if (compra === '-' || venda === '-' || compra === 0 || venda === 0) return '-';
    let lucro = venda - compra;
    let percentual = ((lucro / compra) * 100).toFixed(1);
    let classe = lucro > 0 ? 'text-success' : 'text-danger';
    return '<span class="' + classe + '">+' + lucro.toLocaleString('pt-BR') + ' (' + percentual + '%)</span>';
}